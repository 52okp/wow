import type {
  ComponentRecordType,
  GenerateMenuAndRoutesOptions,
} from '@vben/types';

import { generateAccessible } from '@vben/access';

import { message } from 'ant-design-vue';

import { getAllMenusApi } from '#/api';
import { api } from '#/api/console';
import { BasicLayout, IFrameView } from '#/layouts';
import { $t } from '#/locales';

const forbiddenComponent = () => import('#/views/_core/fallback/forbidden.vue');

async function generateAccess(options: GenerateMenuAndRoutesOptions) {
  const pageMap: ComponentRecordType = import.meta.glob('../views/wow/*.vue');

  const layoutMap: ComponentRecordType = {
    BasicLayout,
    IFrameView,
  };

  const menuRows = await api<any[]>('console/navigation');
  const decorate = (routes: any[]) => routes.map(route => {
    const result = {...route, meta: {...route.meta}};
    const row = menuRows.find(x => x.node === route.meta?.serverNode || x.url === route.meta?.serverNode);
    if (row) { const defaults: Record<string,string>={'admin/wow/index':'魔兽资料与攻略','admin/file/index':'系统文件管理','admin/config/index':'系统参数配置'}; result.meta.title = defaults[row.node]===row.title ? route.meta.title : row.title; result.meta.hideInMenu = !Number(row.status); result.meta.order = -Number(row.sort); }
    if (route.children) result.children = decorate(route.children);
    return result;
  });
  options.routes = decorate(options.routes);
  return await generateAccessible('frontend', {
    ...options,
    fetchMenuListAsync: async () => {
      message.loading({
        content: `${$t('common.loadingMenu')}...`,
        duration: 1.5,
      });
      return await getAllMenusApi();
    },
    // 可以指定没有权限跳转403页面
    forbiddenComponent,
    // 如果 route.meta.menuVisibleWithForbidden = true
    layoutMap,
    pageMap,
  });
}

export { generateAccess };
