;PRINT_END
G90 ;Absolute positionning
M83 ; extruder relative mode
G92 E0 ; zero the extruder
G1 E-1.5 F1800
G2 I1 J0 Z{max_layer_z+0.5} F3000 ; lower z a little
G90
G1 X10 Y{print_bed_max[1]*0.8} Z{min(max_layer_z+50, printable_height)} E-5 F{travel_speed*60} ; Move print head up
M106 S0 ;Turn-off fan
M104 S0 ;Turn-off hotend
M140 S0 ;Turn-off bed
M84 X Y E ;Disable all steppers but Z
