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
        return $this->store->sql("SELECT g.id,g.title,g.category,g.updated_at,g.revision,
                CASE WHEN g.published='{}' THEN 0 ELSE 1 END AS is_published,
                CASE WHEN p.draft LIKE '%\"quest\":{%' THEN 'quest' ELSE 'article' END AS kind
            FROM {guide} g LEFT JOIN {guideprofile} p ON p.id=g.id
            ORDER BY g.updated_at DESC,g.id DESC")->fetchAll(PDO::FETCH_ASSOC);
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
