// Recognition of the observed Instagram caption composer, not generic chat.
export function editorRole(node){
 if(!node?.matches?.('[role="textbox"][contenteditable="true"]')||
    !node.getClientRects?.().length||!node.closest?.('[role="dialog"]'))return null;
 const label=node.getAttribute('aria-label')||'';
 const placeholder=node.getAttribute('aria-placeholder')||'';
 const caption=/^(Ajoutez une légende|Write a caption|Add a caption)(?:\.{3}|…)?$/i;
 return caption.test(label)&&caption.test(placeholder)?'instagram.caption-composer':null;
}
export function editorContext(){return null}
