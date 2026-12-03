import {describe,expect,it} from 'vitest';
import {installerText} from '../src/installer-language';
import {installerStatuses} from '../src/installer-search';
import {navigationKey,readNavigation} from '../src/dashboard-navigation';

describe('Installer display language',()=>{
 it('localizes every search status without changing its German filter value',()=>{
  for(const status of installerStatuses){
   expect(installerText('tr',status)).not.toBe(status);
   expect(installerText('de',status)).toBe(status);
  }
 });
 it('keeps identifiers intact and localizes progress and time labels',()=>{
  expect(installerText('tr','HA403073')).toBe('HA403073');
  expect(installerText('tr','Übertragung 32 %')).toBe('Aktarım %32');
  expect(installerText('tr','14:00–15:00 Uhr')).toBe('14:00–15:00');
 });
});
describe('Tab navigation',()=>{
 it('separates users, roles and project-specific folder selections',()=>{
  expect(navigationKey('a','gu')).not.toBe(navigationKey('b','gu'));
  expect(navigationKey('a','admin')).not.toBe(navigationKey('a','gu'));
  expect(navigationKey('a/b','c')).not.toBe(navigationKey('a','b/c'));
 });
 it('falls back to the normal entry point if storage is unavailable',()=>{
  expect(readNavigation('example')).toEqual({});
 });
});
