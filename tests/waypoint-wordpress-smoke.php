<?php
// Minimal stand-ins for WordPress boundary functions, not a WP runtime.
define('ABSPATH',__DIR__);
define('WAYPOINT_PUBLIC_ORIGIN','https://example.test');
function add_shortcode($name,$fn){}
function add_action($name,$fn){}
function shortcode_atts($defaults,$atts,$name){return array_merge($defaults,$atts);}
function determine_locale(){return 'zh_CN';}
function esc_attr($s){return htmlspecialchars($s,ENT_QUOTES,'UTF-8');}
function esc_html($s){return htmlspecialchars($s,ENT_QUOTES,'UTF-8');}
function esc_url($s){return esc_attr($s);}
function wp_parse_url($s){return parse_url($s);}
function is_wp_error($x){return false;}
function wp_remote_retrieve_response_code($x){return $x['code'];}
function wp_remote_retrieve_body($x){return $x['body'];}
function wp_safe_remote_get($url,$options){
 if ($url!=='https://example.test/events/fictional/display/feed?lang=zh-Hans'||$options['redirection']!==0||$options['timeout']!==8) throw new Exception('wrong request');
 return array('code'=>200,'body'=>json_encode(array('version'=>1,'slug'=>'fictional','locale'=>'zh-Hans','title'=>'<script>bad</script>','matches'=>array(array('status'=>'playing','code'=>'match-1','courtLabel'=>'1 号球场','division'=>'单打','time'=>'09:00','date'=>'2027-01-16','score'=>array(3,2),'secret'=>'never expose')))));
}
require __DIR__.'/../integrations/wordpress/waypoint-public-display.php';
$html=waypoint_public_display_shortcode(array('event'=>'fictional'));
if(strpos($html,'&lt;script&gt;')===false||strpos($html,'<script>')!==false||strpos($html,'3 – 2')===false||strpos($html,'比赛中')===false||strpos($html,'never expose')!==false)throw new Exception('unsafe output');
if(strpos(waypoint_public_display_shortcode(array('event'=>'../invalid')),'暂无法获取')===false) throw new Exception('invalid slug accepted');
echo "WordPress boundary mock: escaped, selected-language, read-only score and rejected invalid slug.\n";
