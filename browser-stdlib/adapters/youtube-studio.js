// Only the initial upload dialog's preparation controls. Publication is not a role here.
export const controlRoles=Object.freeze(['youtube.studio.create','youtube.studio.upload-video']);
export function controlRole(control) {
 if(!control?.visible||control.disabled)return null;
 if(control.role==='button'&&['Créer','Create'].includes(control.label))return 'youtube.studio.create';
 if(['button','menuitem'].includes(control.role)&&['Importer des vidéos','Importer une vidéo','Upload videos','Upload video'].includes(control.label))return 'youtube.studio.upload-video';
 return null;
}
