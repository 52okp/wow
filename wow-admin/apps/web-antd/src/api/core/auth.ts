import {api,bootstrapSession} from '../console';
export namespace AuthApi{export interface LoginParams{username?:string;password?:string;verify?:string;uniqid?:string;}export interface LoginResult{accessToken:string;}}
export async function loginApi(data:AuthApi.LoginParams):Promise<AuthApi.LoginResult>{await bootstrapSession();await api('login/index',data);return{accessToken:'php-session'};}
export async function logoutApi(){await api('login/out',{});}
export async function refreshTokenApi(){return{data:'php-session',status:200};}
export async function getAccessCodesApi():Promise<string[]>{return(await api('console/session')).codes;}