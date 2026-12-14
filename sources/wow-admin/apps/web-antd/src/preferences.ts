import {defineOverridesPreferences} from '@vben/preferences';
export const overridesPreferences=defineOverridesPreferences({
app:{name:'魔兽世界无限',defaultHomePath:'/overview',locale:'zh-CN',accessMode:'frontend',enableCheckUpdates:false,defaultAvatar:'/static/console/logo.svg',enableRefreshToken:false},
logo:{source:'/static/console/logo.svg'},copyright:{companyName:'魔兽世界无限',companySiteLink:'https://wow.52okp.com',date:'2026'},
theme:{mode:'light',colorPrimary:'hsl(217 91% 60%)',radius:'0.5'},widget:{notification:false,languageToggle:false,lockScreen:false,timezone:false},shortcutKeys:{globalLockScreen:false},tabbar:{keepAlive:false}});