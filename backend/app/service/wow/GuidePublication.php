<?php
declare(strict_types=1);
namespace app\service\wow;

use PDO;

/** A selection refers to the exact revisions shown in the guide list. */
final class GuidePublication
{
    public function __construct(private Store $store) {}

    public function listing(): array
    {
        // The client filters just this header list. Never send article bodies or route data.
        (new GuideDiscovery($this->store))->install();
        $cursor=$this->store->sql("SELECT g.id,g.title,g.category,g.updated_at,g.revision,
                CASE WHEN g.published='{}' THEN p.draft ELSE p.live END AS profile,
                CASE WHEN g.published='{}' THEN 0 ELSE 1 END AS is_published,
                CASE WHEN p.draft LIKE '%\"quest\":{%' THEN 'quest' ELSE 'article' END AS kind
            FROM {guide} g LEFT JOIN {guideprofile} p ON p.id=g.id
            ORDER BY g.updated_at DESC,g.id DESC");
        $rows=[];
        while($row=$cursor->fetch(PDO::FETCH_ASSOC)){
            $channels=GuideDiscovery::channels($row['profile'] ? Store::decode($row['profile']) : []);
            unset($row['profile']);
            $row['revision']=(int)$row['revision'];
            $row['is_published']=(int)$row['is_published'];
            $rows[]=$row+$channels;
        }
        return $rows;
    }

    /** A channel edit is NOT a publish. Never copy the current draft into the live body. */
    public function channels(string $id,int $revision,bool $webVisible,bool $miniVisible,int $miniPin,string $actor):void
    {
        if(!preg_match('/^[a-f0-9]{32}$/D',$id) || $revision<1)
            throw new Fault('INVALID_ARGUMENT','攻略编号或版本无效');
        $flags=GuideDiscovery::channels(compact('webVisible','miniVisible','miniPin'));
        $profile=new GuideDiscovery($this->store);
        $profile->install();
        $this->store->writeTransaction(function()use($id,$revision,$flags,$actor,$profile){
            $row=$this->store->sql('SELECT revision,published FROM {guide} WHERE id=?',[$id])->fetch(PDO::FETCH_ASSOC);
            if(!$row)throw new Fault('NOT_FOUND','攻略不存在',404);
            if((int)$row['revision']!==$revision)throw new Fault('CONFLICT','攻略已被修改，请刷新列表',409);
            $published=Store::decode($row['published']);
            $draft=$profile->draft($id);
            $before=GuideDiscovery::channels($published ?: $draft);
            $live='';
            if($published){
                $published=$flags+$published;
                // Use only public metadata, including on legacy rows without a profile.
                $index=array_intersect_key($published,array_flip(['title','publishedAt','tags','paths','pin','autoLinks']));
                if(isset($published['quest']))$index['quest']=QuestRoute::index($published['quest']);
                $live=Store::json($flags+$index);
            }
            $this->store->sql('DELETE FROM {guideprofile} WHERE id=?',[$id]);
            $this->store->sql('INSERT INTO {guideprofile} (id,draft,live) VALUES (?,?,?)',
                [$id,Store::json($flags+$draft),$live]);
            $this->store->sql('UPDATE {guide} SET published=?,revision=revision+1,actor=? WHERE id=?',
                [$published ? Store::json($published) : '{}',$actor,$id]);
            $this->store->sql('INSERT INTO {audit} (id,action,actor,payload,created_at) VALUES (?,?,?,?,?)',
                [bin2hex(random_bytes(16)),'guide-channels',$actor,Store::json([
                    'id'=>$id,'revision'=>$revision,'before'=>$before,'after'=>$flags,
                ]),gmdate('c')]);
        });
    }

    private function one(string $action, string $id, int $revision, string $actor): void
    {
        $row=$this->store->sql("SELECT id,title,category,cover,summary,content,revision,
            CASE WHEN published='{}' THEN 0 ELSE 1 END AS is_live FROM {guide} WHERE id=?",[$id])->fetch(PDO::FETCH_ASSOC);
        if(!$row)throw new Fault('NOT_FOUND','攻略已删除');
        if((int)$row['revision']!==$revision)throw new Fault('CONFLICT','内容已变动，请重新核对');
        if($action==='unpublish'){
            if(!(int)$row['is_live'])throw new Fault('CONFLICT','已经是草稿');
            $this->store->guideAction($id,$revision,'unpublish',$actor);
            return;
        }
        if((int)$row['is_live'])throw new Fault('CONFLICT','已有发布副本，未覆盖');
        unset($row['is_live']);
        $row['publish']=true;
        $row+=(new GuideDiscovery($this->store))->draft($id);
        // saveGuide validates the complete route, then compares revision again inside the write lock.
        $this->store->saveGuide($row,$actor);
        try {
            GuideMigration::bindPublished($id);
        } catch (\Throwable $e) {
            throw new Fault('BINDING','攻略已发布，原站说明关联需检查');
        }
    }

    public function apply(string $action, array $items, string $actor): array
    {
        if(!in_array($action,['publish','unpublish'],true)||!array_is_list($items)||!$items||count($items)>10)
            throw new Fault('INVALID_ARGUMENT','批量操作无效，每次请求限 1 至 10 条');
        $seen=[];
        foreach($items as $item){
            $id=$item['id']??null;
            if(!is_string($id)||!preg_match('/^[a-f0-9]{32}$/D',$id)||isset($seen[$id])
                ||!is_int($item['revision']??null)||$item['revision']<1)
                throw new Fault('INVALID_ARGUMENT','所选攻略编号或版本无效，请刷新');
            $seen[$id]=true;
        }
        $results=[];
        foreach($items as $item){
            $id=$item['id'];
            try {
                $this->one($action,$id,$item['revision'],$actor);
                $results[]=['id'=>$id,'ok'=>true];
            } catch (Fault $e) {
                $results[]=['id'=>$id,'ok'=>$e->key==='BINDING','message'=>$e->getMessage()];
            } catch (\Throwable $e) {
                $results[]=['id'=>$id,'ok'=>false,'message'=>'操作异常，请核对列表及后台日志'];
            }
        }
        return $results;
    }
}
