/** Provider-neutral result prompt; no dispatch or admission.
 * Registry deliberately contains only the existing ChatGPT route. Claude and
 * Mistral require their own reviewed route, authority and return composition.
 */
const CHATGPT=Object.freeze({
  provider:'chatgpt',channel:'browser',idPrefix:'ctn_chatgpt_browser_',
  receiptPrefix:'chatgpt-browser:',capability:'browser.chatgpt.turn',
  policyKey:'chatgpt_turn_policy',resumeTo:'handler:chatgpt-browser-result-observer',
  dispatchMode:'cps:assigned-browser-turn/v1',
  mandateError:'signed_chatgpt_turn_mandate_required',
  hopError:'signed_chatgpt_turn_hop_limit',
});
export function registeredBrowserCpsRoute(provider){
  return provider==='chatgpt'?CHATGPT:null;
}
const ID=id=>typeof id==='string'&&/^ctn_[a-zA-Z0-9_]{3,120}$/.test(id);
const valid=x=>typeof x==='string'&&x.length>0&&x.length<=180;

export function buildAssignedBrowserCpsPrompt(c,route){
  if(!route||!ID(c?.continuation_id)||
      (c.provider!=null&&c.provider!==route.provider)||
      (c.channel!=null&&c.channel!==route.channel)||
      c?.state?.dispatch_mode!==route.dispatchMode||
      typeof c.state.question!=='string'||!c.state.question.trim()||
      !valid(c.correlation?.challenge)||!valid(c.attempt_id)||
      !valid(c.execution_binding_ref)||!Number.isSafeInteger(c.version)||c.version<1)
    return {ok:false,error:'invalid_assigned_continuation'};
  const template={protocol:'cop.continuation-result-submit/v0',
    continuation_id:c.continuation_id,attempt_id:c.attempt_id,
    execution_binding_ref:c.execution_binding_ref,
    continuation_version:String(c.version),
    idempotency_key:route.receiptPrefix+c.continuation_id+':final',
    step_result:{protocol:'cogentia.step_result/v1',
      continuation_id:c.continuation_id,challenge:c.correlation.challenge,
      status:'answered',result:{answer:'[Votre réponse réelle à la question]',
        packet_status:'[completed, continue ou blocked selon votre jugement]',
        next_action:'[identifiant bref uniquement si continue]',
        next_question:'[instruction précise de la prochaine étape, uniquement si continue]'}}};
  const prompt=[
    '[COGENTIA JUDGMENT - NE PAS INTERAGIR] — traitement d’un paquet cognitif sous mandat.',
    'Vous êtes le JudgmentHandler d’une continuation CPS attribuée par Cogentia.',
    'Tâche :',c.state.question,
    'À l’issue de votre travail, utilisez réellement le connecteur Cogentia et appelez',
    'cogentia_continuation_result_submit en adaptant les champs de réponse du modèle ci-dessous.',
    'Conservez EXACTEMENT les identifiants, challenge, version et clé d’idempotence.',
    'Remplacez les valeurs entre crochets par votre réponse ; ne copiez pas les exemples.',
    'Pour un paquet cognitif achevé, choisissez result.packet_status="completed".',
    'Si le travail doit progresser, choisissez result.packet_status="continue" et indiquez result.next_action (identifiant court)',
    'ainsi que result.next_question (l’instruction cognitive exacte de l’étape suivante).',
    'Si le paquet est bloqué, choisissez result.packet_status="blocked" et expliquez pourquoi dans result.answer.',
    'Le paquet décrit le travail ; le mandat délimite seulement vos permissions. Jugez librement la progression du paquet dans ces limites.',
    'Modèle d’arguments de l’outil à compléter :',JSON.stringify(template),
    'N’annoncez pas de livraison réussie sans reçu MCP. En cas d’absence de connecteur, répondez TOOL_UNAVAILABLE.',
  ].join('\n\n');
  return prompt.length<=6000?{ok:true,prompt}:{ok:false,error:'assigned_prompt_too_long'};
}
