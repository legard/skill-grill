import { chooseAction } from './policy.mjs';

export const act = (view) => chooseAction({}, view);
export default { act };
