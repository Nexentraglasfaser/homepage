import {useInstallerText} from './installer-language';

export function BelmSplitter({number,outputs,type,planOnly=false}:{
  number:string; outputs:string; type:string; planOnly?:boolean;
}) {
  const t=useInstallerText();
  return <div>
    {planOnly && <strong>{t('Planreferenz · Spleißziel offen')}</strong>}
    <h3>{t('MUX / Splitter')} {t('Nr.')} {number}</h3>
    <p><strong>{t(outputs.includes(',') || outputs.includes('–') ? 'Ausgänge' : 'Ausgang')} {outputs || t('offen')}</strong>
      <br/>{t('Typ')} {type}</p>
  </div>;
}
