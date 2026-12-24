<?php
// MU-plugin for the disposable WordPress runtime. No external requests.
add_filter('pre_http_request',function($pre,$args,$url){
    if(strpos($url,'https://fixture.example/events/fictional/display/feed?lang=')!==0)return new WP_Error('fixture_only','External requests disabled in fixture');
    $zh=substr($url,-7)==='zh-Hans';
    $lang=$zh?'zh-Hans':'en';
    $data=array('version'=>1,'slug'=>'fictional','locale'=>$lang,'title'=>$zh?'虚构演练赛事':'Fictional rehearsal','matches'=>array(
      array('code'=>'fixture-1','status'=>'playing','courtLabel'=>$zh?'1 号球场':'Court 1','division'=>$zh?'单打':'Singles','date'=>'2027-01-16','time'=>'09:00','score'=>array(3,2)),
      array('code'=>'fixture-2','status'=>'scheduled','courtLabel'=>$zh?'2 号球场':'Court 2','division'=>$zh?'双打':'Doubles','date'=>'2027-01-16','time'=>'09:15')
    ));
    return array('headers'=>array('content-type'=>'application/json'),'body'=>wp_json_encode($data),'response'=>array('code'=>200,'message'=>'OK'),'cookies'=>array(),'filename'=>null);
},10,3);
