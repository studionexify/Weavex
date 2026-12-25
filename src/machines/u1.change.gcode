G91
G1 Z1.5 F600
G90
G1 F21000
M109 S{new_filament_temp} T{next_extruder}
M400
T{next_extruder}
{if initial_extruder != next_extruder}
SM_PRINT_PREEXTRUDE_FILAMENT INDEX={next_extruder}
{endif}
G90
