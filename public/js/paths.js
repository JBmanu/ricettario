/** Tutti gli indirizzi delle pagine, in un posto solo. */
import { STATUS } from './config.js';

export const ROUTE = { done: STATUS.done.path, todo: STATUS.todo.path, dish: 'piatto', create: 'nuova', edit: 'modifica', cook: 'cucina', shopping: 'spesa', foods: 'ingredienti', settings: 'impostazioni' };

const to = (path, params = {}) => {
  const p = new URLSearchParams(Object.entries(params).filter(([, v]) => v));
  return `#/${path}${p.size ? `?${p}` : ''}`;
};
export const paths = {
  list: (status, params) => to(ROUTE[status], params),
  dish: (id, variantId) => to(`${ROUTE.dish}/${id}`, { v: variantId }),
  create: (params) => to(ROUTE.create, params),
  edit: (recipeId) => to(`${ROUTE.edit}/${recipeId}`),
  /** factor: quanto farne rispetto alle dosi della ricetta */
  cook: (recipeId, factor) => to(`${ROUTE.cook}/${recipeId}`, { q: factor !== 1 && factor }),
  shopping: () => to(ROUTE.shopping),
  foods: () => to(ROUTE.foods),
  settings: () => to(ROUTE.settings),
};
