<?php
declare(strict_types=1);
namespace app\service\wow;

use PDO;

/** Derived only from published library rows. Page publication remains an independent decision. */
final class NativeRecords
{
    public const TYPES = ['items'=>'item','spells'=>'spell','npcs'=>'npc','quests'=>'quest'];

    public function __construct(private Store $store) {}

    public function install(): void
    {
        $suffix=$this->store->driver()==='mysql'?' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin':'';
        $this->store->sql('CREATE TABLE IF NOT EXISTS {nativerecord} (
            id VARCHAR(64) PRIMARY KEY, section VARCHAR(16) NOT NULL, payload LONGTEXT NOT NULL
        )'.$suffix);
    }

    private static function parentId(string $section): string
    {
        return hash('sha256','/data/library/'.$section.'.json');
    }

    public function ready(string $section): bool
    {
        return (bool)$this->store->sql('SELECT 1 FROM {nativerecord} WHERE id=?',[self::parentId($section)])->fetchColumn();
    }

    // The old site can keep serving reads while the upgrade is being installed.
    public function lookup(string $kind,string $number): array
    {
        $section=array_search($kind,self::TYPES,true);
        $id=hash('sha256',"/$kind/$number/");
        $parent=self::parentId($section);
        try {
            $rows=$this->store->sql('SELECT id,payload FROM {nativerecord} WHERE id IN (?,?)',[$parent,$id])->fetchAll(PDO::FETCH_KEY_PAIR);
        } catch (\PDOException $e) {
            if ($e->getCode()!=='42S02' && !str_contains($e->getMessage(),'no such table')) throw $e;
            $rows=[];
        }
        if (isset($rows[$parent])) {
            if (isset($rows[$id])) return [Store::decode($rows[$id]),Store::decode($rows[$parent])];
        } else {
            $packed=$this->store->sql('SELECT published FROM {native} WHERE id=?',[$parent])->fetchColumn();
            if ($packed) {
                $data=NativeContent::unpack($packed);
                foreach ($data['rows'] as $row) {
                    if ((string)$row['id']===$number) return [$row,$data['columns']??[]];
                }
            }
        }
        throw new Fault('NOT_FOUND','此资料已下架',404);
    }

    /** Caller holds the publication transaction. The parent row stores columns and marks a complete index. */
    public function replace(string $section,array $data): void
    {
        $kind=self::TYPES[$section];
        $this->store->sql('DELETE FROM {nativerecord} WHERE section=?',[$section]);
        $args=[];
        foreach ($data['rows']??[] as $row) {
            $number=(string)$row['id'];
            Store::identity($kind,$number);
            $args[]=hash('sha256',"/$kind/$number/");
            $args[]=$section;
            $args[]=Store::json($row);
            if (count($args)>=450) {
                $this->insert($args);
                $args=[];
            }
        }
        $args[]=self::parentId($section);
        $args[]=$section;
        $args[]=Store::json($data['columns']??[]);
        $this->insert($args);

        // Never overwrite a page's draft or published snapshot just because the parent omitted it.
        $this->store->sql("UPDATE {nativeindex} SET visible=CASE WHEN id IN (
            SELECT r.id FROM {nativerecord} r JOIN {native} n ON n.id=r.id
            WHERE r.section=? AND n.published<>''
        ) THEN 1 ELSE 0 END WHERE path LIKE ?",[$section,"/$kind/%"]);
    }

    private function insert(array $args): void
    {
        $values=implode(',',array_fill(0,intdiv(count($args),3),'(?,?,?)'));
        $this->store->sql("INSERT INTO {nativerecord} (id,section,payload) VALUES ".$values,$args);
    }

    public function contains(string $kind,string $id): bool
    {
        $section=array_search($kind,self::TYPES,true);
        if (!$this->ready($section)) {
            // During the initial import page shards arrive before the library shard.
            return true;
        }
        return (bool)$this->store->sql('SELECT 1 FROM {nativerecord} WHERE id=?',[$id])->fetchColumn();
    }

    /** One transaction per library, restartable. Never auto-publish an ambiguous legacy draft. */
    public function rebuild(bool $missingOnly=true): void
    {
        foreach (self::TYPES as $section=>$kind) {
            if ($missingOnly && $this->ready($section)) continue;
            $this->store->writeTransaction(function() use ($section,$missingOnly) {
                if ($missingOnly && $this->ready($section)) return;
                $snapshot=$this->store->sql('SELECT published FROM {native} WHERE id=?',[self::parentId($section)])->fetchColumn();
                if ($snapshot!==false) $this->replace($section,$snapshot===''?[]:NativeContent::unpack($snapshot));
            });
        }
    }

    public function inspect(): array
    {
        $report=[];
        foreach (self::TYPES as $section=>$kind) {
            $packed=$this->store->sql('SELECT published FROM {native} WHERE id=?',[self::parentId($section)])->fetchColumn();
            $data=$packed?NativeContent::unpack($packed):[];
            $members=array_fill_keys(array_column($data['rows']??[],'id'),true);
            $hidden=[]; $drift=0;
            $pages=$this->store->sql("SELECT n.path, CASE WHEN n.published='' THEN 0 ELSE 1 END AS live, i.visible
                FROM {native} n LEFT JOIN {nativeindex} i ON i.id=n.id WHERE n.path LIKE ?",["/$kind/%"]);
            while ($page=$pages->fetch(PDO::FETCH_ASSOC)) {
                $number=basename($page['path']);
                $present=isset($members[$number]);
                if ($present && !$page['live']) $hidden[]=$number;
                if ($page['visible']===null || (bool)$page['visible']!==($present && $page['live'])) $drift++;
                unset($members[$number]);
            }
            $report[$section]=['visibleMismatch'=>$drift,'missingPages'=>array_keys($members),'unpublishedReview'=>$hidden];
        }
        return $report;
    }
}
