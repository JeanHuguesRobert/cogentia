/** Compatibility entry point for the existing ChatGPT CPS producer.
 * Preserve IDs, journal keys, budgets, mandate policy and result observer.
 */
import {prepareAssignedBrowserCpsContinuation} from './browser-cps-assignment.js';
export async function prepareAssignedChatgptCpsContinuation(options={}){
  return prepareAssignedBrowserCpsContinuation({...options,provider:'chatgpt'});
}
