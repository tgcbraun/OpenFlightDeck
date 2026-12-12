# Read-only X-Plane 12 FD and fuel diagnostic. Run once per desired cockpit state.
$base = 'http://127.0.0.1:8086/api/v3'
$refs = (Invoke-RestMethod "$base/datarefs" -TimeoutSec 5).data
$lookup = @{}
foreach ($r in $refs) { $lookup[$r.name] = $r.id }
$targets = [ordered]@{
    'XP pitch' = 'sim/cockpit2/gauges/indicators/pitch_AHARS_deg_pilot'
    'XP roll' = 'sim/cockpit2/gauges/indicators/roll_AHARS_deg_pilot'
    'XP FD bars' = 'sim/cockpit2/autopilot/flight_director_command_bars_pilot'
    'XP FD master' = 'sim/cockpit2/autopilot/flight_director_master_pilot'
    'XP FD mode' = 'sim/cockpit2/autopilot/flight_director_mode'
    'XP FD pitch' = 'sim/cockpit2/autopilot/flight_director_pitch_deg'
    'XP FD roll' = 'sim/cockpit2/autopilot/flight_director_roll_deg'
    'Felis FD switch' = 'B742/AP_panel/flight_dir_on_sw'
    'Felis FD on' = 'B742/INT_AP/FD_on'
    'Felis ADI pitch' = 'B742/ADI/pitch_ind_deg'
    'Felis ADI roll' = 'B742/ADI/roll_ind_deg'
    'Felis ADI pitch ratio' = 'B742/ADI/pitch_dir_ratio'
    'Felis ADI roll ratio' = 'B742/ADI/roll_dir_ratio'
    'Felis APFD pitch' = 'B742/INT_AP/APFD_pitch'
    'Felis APFD roll' = 'B742/INT_AP/APFD_roll'
    'Felis pitch show' = 'B742/INT_AP/APFD_pitch_show'
    'Felis roll show' = 'B742/INT_AP/APFD_roll_show'
    'XP fuel kg' = 'sim/flightmodel/weight/m_fuel_total'
    'Felis calc fuel' = 'B742/INT_fuel/total_calc_fuel'
}
function Test-FD {
    foreach ($item in $targets.GetEnumerator()) {
        $id = $lookup[$item.Value]
        if ($null -eq $id) { '{0,-23}: NOT FOUND' -f $item.Key; continue }
        try {
            $r = Invoke-RestMethod "$base/datarefs/$id/value" -TimeoutSec 3
            '{0,-23}: {1}' -f $item.Key, ($r.data -join ', ')
        } catch { '{0,-23}: ERROR' -f $item.Key }
    }
}
Test-FD
