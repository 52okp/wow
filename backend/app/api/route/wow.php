<?php
declare(strict_types=1);
use think\facade\Route;
Route::get('wow/v1/native-content','Wow/endpoint')->append(['action'=>'native-content']);
Route::get('wow/v1/native-search','Wow/endpoint')->append(['action'=>'native-search']);
Route::get('wow/v1/native-sitemap','Wow/endpoint')->append(['action'=>'native-sitemap']);
Route::get('wow/v1/home','Wow/endpoint')->append(['action'=>'home']);
Route::get('wow/v1/categories','Wow/endpoint')->append(['action'=>'categories']);
Route::get('wow/v1/records','Wow/endpoint')->append(['action'=>'records']);
Route::get('wow/v1/records/:kind/:id/relations','Wow/endpoint')->append(['action'=>'relations']);
Route::get('wow/v1/records/:kind/:id','Wow/endpoint')->append(['action'=>'detail']);

Route::get('wow/v1/guides','Wow/endpoint')->append(['action'=>'guide-list']);
Route::get('wow/v1/guide-categories','Wow/endpoint')->append(['action'=>'guide-categories']);
Route::get('wow/v1/guide-sitemap','Wow/endpoint')->append(['action'=>'guide-sitemap']);
Route::get('wow/v1/guides/:id','Wow/endpoint')->append(['action'=>'guide-detail']);

Route::get('wow/v1/guide-bindings','Wow/endpoint')->append(['action'=>'guide-bindings']);
