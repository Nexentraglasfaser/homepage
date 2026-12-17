import {installerCable} from './installer-cable';
import {useInstallerText} from './installer-language';
import type {OperationRecord} from './operations-model';

export function InstallerCable({record}:{record:OperationRecord}) {
  const t=useInstallerText();
  const {count,source,warning}=installerCable(record);
  return <span className={'installer-cable'+(warning?' needs-review':'')}>
    <span>{t('Zu verwendendes Kabel')}</span>
    <strong>{count?count+' '+t('Fasern'):t('Prüfen')}</strong>
    <small>{t(source)}{warning&&count?' · '+t(warning):''}</small>
  </span>;
}
