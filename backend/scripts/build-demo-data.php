<?php
declare(strict_types=1);
require dirname(__DIR__).'/vendor/autoload.php';
use app\service\wow\{Schema,Store,Query};

$dir=dirname(__DIR__,2).'/wow-backend-dist/test-data';
if(!is_dir($dir))mkdir($dir,0755,true);
$record=static function(string $kind,string $id,string $name,string $summary,array $facts,array $relations=[]):array{
    return ['kind'=>$kind,'id'=>$id,'name'=>'【测试】'.$name,'nameEn'=>'Demo '.$kind.' '.$id,'iconUrl'=>null,'websiteUrl'=>null,
        'summary'=>$summary,'badges'=>['导入演示','虚构资料'],'facts'=>array_map(static fn($key,$value)=>['key'=>$key,'label'=>$key,'value'=>$value],array_keys($facts),array_values($facts)),
        'sections'=>[['key'=>'description','title'=>'资料说明','text'=>$summary],['key'=>'testing','title'=>'可以尝试的操作','text'=>'搜索名称、查看详情、修改名称或摘要，然后构建发布以检查变化。']],
        'images'=>[],'sources'=>[['name'=>'本地生成的虚构测试资料，不代表真实魔兽世界数据']],
        'notices'=>['仅供测试站导入演示。ID、属性、掉落和任务剧情均为虚构。'],'relations'=>$relations];
};
$ref=static fn(string $kind,string $id,string $name)=>['kind'=>$kind,'id'=>$id,'name'=>'【测试】'.$name];
$rows=[
    $record('item','990000001','星辉矿石','一块泛着蓝色微光的矿石，用于演示材料资料、堆叠信息及任务奖励。',['分类'=>'制造材料','品质'=>'优秀','最大堆叠'=>'200','获取方式'=>'星辉试炼洞窟']),
    $record('item','990000002','试炼守卫之剑','副本掉落的演示武器，可以在后台将名称改成你喜欢的名称。',['分类'=>'单手剑','品质'=>'精良','物品等级'=>'100（演示值）','力量'=>'+25（演示值）']),
    $record('item','990000003','旅人补给药水','任务奖励的演示消耗品；用于测试一项任务关联多个奖励。',['分类'=>'消耗品','品质'=>'普通','最大堆叠'=>'20']),
    $record('spell','990000101','星辉护盾','为施法者生成一层持续数秒的护盾，仅用于法术详情演示。',['类型'=>'防护','施法时间'=>'瞬发','冷却时间'=>'30 秒（演示值）']),
    $record('npc','990000201','洞窟守卫阿洛','守卫试炼洞窟的虚构首领，出现在副本首领关联中。',['类型'=>'首领','区域'=>'星辉试炼洞窟','阵营'=>'敌对']),
    $record('quest','990000301','收集星辉矿石','前往洞窟收集矿石，完成后获得补给药水，并解锁后续试炼任务。',['任务类型'=>'收集','目标'=>'收集 5 块星辉矿石','起始地点'=>'试炼营地'],[
        'next'=>[$ref('quest','990000302','挑战洞窟守卫')],'rewards'=>[$ref('item','990000003','旅人补给药水')]]),
    $record('quest','990000302','挑战洞窟守卫','完成收集任务后挑战阿洛，可在演示武器和矿石中选择奖励。',['任务类型'=>'副本','目标'=>'击败洞窟守卫阿洛'],[
        'previous'=>[$ref('quest','990000301','收集星辉矿石')],'rewardChoices'=>[$ref('item','990000002','试炼守卫之剑'),$ref('item','990000001','星辉矿石')]]),
    $record('dungeon','990000401','星辉试炼洞窟','一个用于后台功能演示的虚构小型副本，包含首领、掉落与关联任务。',['人数'=>'5 人','首领数量'=>'1','难度'=>'测试难度'],[
        'bosses'=>[$ref('npc','990000201','洞窟守卫阿洛')],'loot'=>[$ref('item','990000001','星辉矿石'),$ref('item','990000002','试炼守卫之剑')],
        'quests'=>[$ref('quest','990000301','收集星辉矿石'),$ref('quest','990000302','挑战洞窟守卫')]])
];
foreach($rows as $row)Store::validateRecord($row);
$body=implode('',array_map(static fn($row)=>Store::json($row)."\n",$rows));
$file=$dir.'/wow-demo-8-records.ndjson';
file_put_contents($file,Store::json(['format'=>'wow-data-v1','complete'=>true,'count'=>count($rows),'sha256'=>hash('sha256',$body),'gameBuild'=>null])."\n".$body);
// Exercise the real importer and publisher without connecting to any server or existing database.
$db=new PDO('sqlite::memory:');Schema::install($db);$store=new Store($db);$query=new Query($store);
$batch=$store->stage($file,'demo-check');do{$batch=$store->importStep($batch['id']);}while($batch['status']!=='ready');
if((int)$batch['processed']!==8)throw new RuntimeException('Unexpected import count');
$store->useBatch($batch['id'],'demo-check');$version=$store->beginPublish('demo-check');$store->publishStep($version);$store->enable(true,'demo-check');
if($query->execute('records',['kind'=>'all','q'=>'【测试】'])['data']['total']!==8)throw new RuntimeException('Search mismatch');
$links=0;
foreach($rows as $row){$query->execute('detail',[],$row['kind'],$row['id']);foreach($row['relations'] as $group=>$targets){$result=$query->execute('relations',['relation'=>$group],$row['kind'],$row['id']);if($result['data']['total']!==count($targets))throw new RuntimeException('Relation count mismatch');foreach($result['data']['list'] as $target){if(!$target['available'])throw new RuntimeException('Missing relation');$links++;}}}
file_put_contents($dir.'/validation.json',json_encode(['passed'=>true,'records'=>8,'relations'=>$links,'checks'=>['record schema','NDJSON count and SHA-256','real importer','publication','name search','all record details','all relation targets available'],'test_database'=>'isolated SQLite in memory'],JSON_PRETTY_PRINT|JSON_UNESCAPED_UNICODE)."\n");
echo "PASS: 8 records imported and published; $links relations resolved.\n$file\n";
