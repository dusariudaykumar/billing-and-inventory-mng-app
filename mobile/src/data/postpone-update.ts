import { indiaDay } from '../format';
import { device } from './device';

const key = 'updateLater';

export function postponeUpdate(versionCode: number) {
  device.setItemSync(key, versionCode + ':' + indiaDay());
}

export function isPostponed(versionCode: number) {
  return device.getItemSync(key) === versionCode + ':' + indiaDay();
}
