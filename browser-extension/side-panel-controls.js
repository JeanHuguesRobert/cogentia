/** Native close where supported; older Chromium can disable the default panel.
 * Opening the popup re-enables it before the user's explicit open gesture.
 */
export async function hidePanel(api,windowId){
  if(typeof api.close==='function'){
    try{await api.close({windowId});return 'native';}
    catch(error){if(typeof api.setOptions!=='function')throw error;}
  }
  if(typeof api.setOptions!=='function')throw Error('Fermeture du panneau non disponible.');
  await api.setOptions({enabled:false});
  return 'disabled';
}
export async function enablePanel(api){
  const options=await api.getOptions({});
  if(options.enabled===false)await api.setOptions({enabled:true});
}
