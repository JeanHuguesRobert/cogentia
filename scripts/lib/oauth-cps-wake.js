/** Shared wake message for a commissioned conversational agent, independent
 * of its preferred role. A recipe is not a qualified browser executor.
 * This module performs no navigation, UI action or network call.
 */
const clients=Object.freeze({
 claude:Object.freeze({entry_url:'https://claude.ai/',connector:'remote MCP',
   browser_automation:'explicit_provider_permission_required'}),
 mistral:Object.freeze({entry_url:'https://chat.mistral.ai/',connector:'custom MCP',
   browser_automation:'channel_review_required'}),
 chatgpt:Object.freeze({entry_url:'https://chatgpt.com/',connector:'remote MCP',
   browser_automation:'separate_native_oauth_route_required'})
});
export function prepareOAuthCpsWake(offer){
 const profile=Object.hasOwn(clients,offer?.provider)?clients[offer.provider]:null;
 const match=/^offer:(ctn_oauth_[a-f0-9]{32}):[a-f0-9]{64}$/.exec(offer?.offer_ref||'');
 if(!profile||offer?.ok!==true||offer.status!=='offered_not_dispatched'||
    offer.duplicate!==false||!match||match[1]!==offer.continuation_id)
   return {ok:false,error:'fresh_oauth_offer_required'};
 const args={id:offer.offer_ref,accept_assignment:true};
 const prompt=[
   '[COGENTIA — TRAVAIL ATTRIBUÉ] Un travail vous est proposé par John.',
   'Utilisez votre connecteur Cogentia et appelez réellement cogentia_continuation_inspect avec les arguments suivants :',
   JSON.stringify(args),
   'Si le travail est remis, suivez sa question et ses limites, puis utilisez réellement cogentia_continuation_result_submit avec le modèle de retour reçu. Conservez les identifiants, la version, le challenge et la clé de corrélation.',
   'Si le travail est indisponible ou le connecteur inaccessible, signalez-le. Ne fabriquez ni rapport ni reçu et ne remplacez pas ce travail par une tâche de votre choix.'
 ].join('\n\n');
 return {ok:true,status:'wake_prepared_not_dispatched',provider:offer.provider,
   continuation_id:offer.continuation_id,entry_url:profile.entry_url,
   connector:profile.connector,browser_automation:profile.browser_automation,
   prompt,execution:false,grants_authority:false};
}
