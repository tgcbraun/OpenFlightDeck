// Physical knob positions, read from the cockpit selectors. The FMA is independent.
export const modeSelectors = [
  {
    id: 'pitchMode', label: 'Pitch mode', ref: 'B742/AP_panel/AP_pitch_mode_sel',
    detents: [
      [-1, 'TURB', 'AP_pitch_mode_TURB'], [0, 'OFF', 'AP_pitch_mode_OFF'],
      [1, 'V/S', 'AP_pitch_mode_VS'], [2, 'IAS', 'AP_pitch_mode_IAS'], [3, 'MACH', 'AP_pitch_mode_MACH']
    ]
  },
  {
    id: 'rollMode', label: 'Roll mode', ref: 'B742/AP_panel/AP_nav_mode_sel',
    detents: [
      [0, 'INS', 'AP_nav_select_INS'], [1, 'HDG', 'AP_nav_select_HDG'],
      [2, 'VOR/LOC', 'AP_nav_select_VOR_LOC'], [3, 'ILS', 'AP_nav_select_ILS'], [4, 'LAND', 'AP_nav_select_LAND']
    ]
  }
];
