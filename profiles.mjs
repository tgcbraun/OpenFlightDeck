// Optional aircraft-specific mappings. Renderer receives the same normalized keys.
export const identityMapping = {
  aircraftPathId: 'sim/aircraft/view/acf_relative_path',
  aircraftAuthorId: 'sim/aircraft/view/acf_author',
  aircraftNameId: 'sim/aircraft/view/acf_ui_name'
};
const captain = a => Array.isArray(a) && typeof a[0]==='number' && Number.isFinite(a[0]) ? a[0] : null;
export const profiles = [{
  name: 'Felis 742',
  refs: {felisVsWheel:'B742/AP_panel/VS_rotary',
    felisFdOn:'B742/INT_AP/FD_on',
    felisFdPitchRatio:'B742/ADI/pitch_dir_ratio',
    felisFdRollRatio:'B742/ADI/roll_dir_ratio'},
  matches(values, ids) {
    const identity = [values.aircraftPathId,values.aircraftAuthorId,values.aircraftNameId].filter(Boolean).join(' ');
    // Felis branding is definitive; a classic 742 identifier additionally needs
    // the Felis-specific dataref to avoid mistaking another developer's 742.
    const branded=/felis/i.test(identity), classic=/(?:b742|747[\s_-]*200)/i.test(identity);
    return (branded && classic) || (Object.hasOwn(ids,'felisVsWheel') && (branded || classic));
  },
  apply(values) {
    const raw = values.felisVsWheel;
    // Symmetric rounding, including negative values and zero.
    return {mcpVerticalSpeed:typeof raw==='number' && Number.isFinite(raw)
      ? Math.sign(raw)*Math.round(Math.abs(raw)*10)*100 || 0 : null,
      // Direct cockpit displacement signals; never fall back to stock FD flags on Felis.
      fdMode:'ratio', fdOn:captain(values.felisFdOn),
      fdPitchRatio:captain(values.felisFdPitchRatio), fdRollRatio:captain(values.felisFdRollRatio),
      fdPitch:null, fdRoll:null};
  }
}];
export const optionalMapping = Object.assign({},identityMapping,...profiles.map(p=>p.refs));
export function applyProfile(values, ids) {
  const profile=profiles.find(p=>p.matches(values,ids));
  const output={...values};
  // Avoid publishing a misleading stock zero before the aircraft is identified.
  const identityKnown=Object.keys(identityMapping).some(k=>typeof values[k]==='string' && values[k].length>0);
  if(profile) Object.assign(output,profile.apply(values));
  else if(Object.keys(profiles[0].refs).some(k=>Object.hasOwn(ids,k)) && !identityKnown) {
    output.mcpVerticalSpeed=null;output.fdOn=null;
  }
  for(const key of Object.keys(optionalMapping)) delete output[key];
  return {values:output,profile:profile?.name || 'Standard'};
}
