import { confirmAction } from './confirmAction';
import { BEFORE_IMPORT_KEY, matchingCheckpoints } from '../../game/saveImport';
import { canWriteSave } from '../../game/saveStorage';
import { clock } from '../../game/clock';
import { useGame } from '../../game/store';
import { preserveExpedition } from '../../game/expeditionRecords';
import { toast } from './widgets';

/** Starting something new replaces the run in progress: ask first. */
export async function okToReplace() {
  const g = useGame.getState();
  if(!canWriteSave()){toast('Reload this tab before replacing the expedition.');return false;}
  const inProgress = !!g.runId;
  if (!inProgress) return true;
  const practice=g.tutorial.active||g.schoolSession||g.firstDiscovery||g.settings.flightPractice;
  if (!await confirmAction('Start a new expedition?',`${practice?'Your current practice session':g.debriefSeen?'Your finished expedition':'Your current expedition'} and its checkpoint slots will be replaced. A field record and a recovery copy will be kept. You can download a full backup first from Saves & backups.`, 'Keep a recovery copy & start')) return false;
  if(!canWriteSave()){toast('Reload this tab before replacing the expedition.');return false;}
  try {localStorage.setItem(BEFORE_IMPORT_KEY,JSON.stringify({save:JSON.stringify({version:3,state:JSON.parse(JSON.stringify({...g,savedT:clock.t}))}),slots:matchingCheckpoints(g)}));} catch {toast('Could not keep a recovery copy. Download a backup before starting another expedition.');return false;}
  preserveExpedition();
  return true;
}
