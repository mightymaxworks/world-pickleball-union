<?php
/**
 * Plugin Name: Waypoint Public Score Display
 * Description: Read-only Waypoint event scoreboard shortcode. Requires a trusted HTTPS origin configured in wp-config.php.
 * Version: 0.1.0
 * Author: Waypoint powered by OurOwn
 */
if (!defined('ABSPATH')) exit;
function waypoint_public_display_shortcode($atts) {
    $a = shortcode_atts(array('event'=>'','lang'=>''), $atts, 'waypoint_scores');
    $slug = (string)$a['event'];
    $lang = $a['lang'] !== '' ? (string)$a['lang'] : (strpos((string)determine_locale(),'zh')===0?'zh-Hans':'en');
    if (!in_array($lang,array('en','zh-Hans'),true)) $lang='en';
    $zh = $lang==='zh-Hans';
    $unavailable = '<p class="waypoint-unavailable" lang="'.esc_attr($lang).'">'.esc_html($zh?'暂无法获取比赛比分。':'Match scores are unavailable.').'</p>';
    if (!defined('WAYPOINT_PUBLIC_ORIGIN') || !preg_match('/^[a-z0-9][a-z0-9-]{0,159}$/D',$slug)) return $unavailable;
    $origin = rtrim((string)WAYPOINT_PUBLIC_ORIGIN,'/');
    $parts = wp_parse_url($origin);
    if (!is_array($parts) || ($parts['scheme']??'')!=='https' || empty($parts['host']) || isset($parts['user']) || isset($parts['pass']) || isset($parts['port']) || isset($parts['path']) || isset($parts['query']) || isset($parts['fragment'])) return $unavailable;
    // The origin is deployment-admin configuration, never a shortcode input.
    // wp_safe_remote_get applies WordPress SSRF protections. No redirects, credentials or retries.
    $res = wp_safe_remote_get($origin.'/events/'.rawurlencode($slug).'/display/feed?lang='.rawurlencode($lang),array('timeout'=>8,'redirection'=>0,'limit_response_size'=>2097152,'headers'=>array('Accept'=>'application/json')));
    if (is_wp_error($res) || wp_remote_retrieve_response_code($res)!==200) return $unavailable;
    $f = json_decode(wp_remote_retrieve_body($res),true);
    if (!is_array($f) || ($f['version']??null)!==1 || ($f['slug']??null)!==$slug || ($f['locale']??null)!==$lang || !is_string($f['title']??null) || !is_array($f['matches']??null) || count($f['matches'])>10000) return $unavailable;
    $labels = $zh?array('playing'=>'比赛中','scheduled'=>'待开始','complete'=>'已结束'):array('playing'=>'In play','scheduled'=>'Upcoming','complete'=>'Completed');
    $out = '<section class="waypoint-public-scores" lang="'.esc_attr($lang).'"><h2>'.esc_html($f['title']).'</h2><p>'.esc_html($zh?'现场比分并非官方赛果。':'Live points are not certified results.').'</p><div class="waypoint-score-grid">';
    $seen=array();
    foreach ($f['matches'] as $m) {
        if (!is_array($m)||!is_string($m['code']??null)||!preg_match('/^[A-Za-z0-9._:-]{1,160}$/D',$m['code'])||isset($seen[strtolower($m['code'])])||!is_string($m['division']??null)||!is_string($m['courtLabel']??null)||!is_string($m['time']??null)||!is_string($m['date']??null)||!is_string($m['status']??null)||!isset($labels[$m['status']])) return $unavailable;
        $seen[strtolower($m['code'])]=true;
        $out.='<article class="waypoint-score-card"><h3>'.esc_html($m['courtLabel']).'</h3><p>'.esc_html($labels[$m['status']].' · '.$m['date'].' · '.$m['time']).'</p><p>'.esc_html($m['division'].' · '.$m['code']).'</p>';
        if ($m['status']==='playing'&&is_array($m['score']??null)&&count($m['score'])===2&&isset($m['score'][0],$m['score'][1])&&is_int($m['score'][0])&&is_int($m['score'][1])&&min($m['score'])>=0&&max($m['score'])<=99) $out.='<p class="waypoint-score-points">'.esc_html($m['score'][0].' – '.$m['score'][1]).'</p>';
        $out.='</article>';
    }
    if (!$seen) $out.='<p>'.esc_html($zh?'暂无公开场次。':'No public matches yet.').'</p>';
    $out.='</div><p><a href="'.esc_url($origin.'/events/'.rawurlencode($slug).'/display?lang='.rawurlencode($lang)).'">'.esc_html($zh?'打开实时计分板':'Open live scoreboard').'</a></p></section>';
    return $out;
}
add_shortcode('waypoint_scores','waypoint_public_display_shortcode');
function waypoint_public_display_style() {
    if (is_singular() && has_shortcode((string)get_post_field('post_content',get_queried_object_id()),'waypoint_scores')) wp_enqueue_style('waypoint-public-display',plugins_url('waypoint-public-display.css',__FILE__),array(),'0.1.0');
}
add_action('wp_enqueue_scripts','waypoint_public_display_style');
