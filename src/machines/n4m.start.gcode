M106 S0
M106 P2 S0
;ELEGOO NEPTUNE 4 MAX
M220 S100 ;Set the feed speed to 100%
M221 S100 ;Set the flow rate to 100%
M104 S140
M190 S[bed_temperature_initial_layer_single]
G90
G28 ;home
G1 Z10 F300
G1 X165 Y0.5 F6000
G1 Z0 F300
M109 S[nozzle_temperature_initial_layer]
G92 E0 ;Reset Extruder
G1 X165 Y0.5 Z0.4 F300 ;Move to start position
G1 X265 E30 F400 ;Draw the first line
G1 Z0.6 F120.0 ;Move to side a little
G1 X260 F3000
G92 E0 ;Reset Extruder
