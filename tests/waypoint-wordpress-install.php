<?php
// Runs only inside a disposable local WordPress Docker instance in CI.
define('WP_INSTALLING',true);
$_SERVER['HTTP_HOST']='127.0.0.1:8088';
$_SERVER['REQUEST_URI']='/';
require '/var/www/html/wp-load.php';
require_once ABSPATH.'wp-admin/includes/upgrade.php';
require_once ABSPATH.'wp-admin/includes/plugin.php';
add_filter('pre_wp_mail','__return_true'); // never send install mail
if(!is_blog_installed())wp_install('Waypoint CMS fixture','fixture-admin','fixture@example.invalid',true,'','fixture-only-password','en_US');
update_option('home','http://127.0.0.1:8088');
update_option('siteurl','http://127.0.0.1:8088');
$result=activate_plugin('waypoint-public-display/waypoint-public-display.php');
if(is_wp_error($result))throw new Exception($result->get_error_message());
$en=wp_insert_post(array('post_title'=>'Fixture EN','post_type'=>'page','post_status'=>'publish','post_content'=>'[waypoint_scores event="fictional" lang="en"]'),true);
$zh=wp_insert_post(array('post_title'=>'Fixture ZH','post_type'=>'page','post_status'=>'publish','post_content'=>'[waypoint_scores event="fictional" lang="zh-Hans"]'),true);
if(is_wp_error($en)||is_wp_error($zh)||!$en||!$zh)throw new Exception('fixture page creation failed');
echo "WPU_PAGE_IDS=$en,$zh\n";
