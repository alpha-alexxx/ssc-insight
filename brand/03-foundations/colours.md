# Colour specifications

The source is src/app/globals.css. OKLCH is authoritative. RGB and HEX are rounded to displayable sRGB. Use primary for actions, accent for selection, muted for quiet surfaces and destructive for destructive actions. Use foreground on a secondary surface for information. Keep chart colours in series order across themes.

## Graphite master

- Foreground #1b1e24 · RGB 27, 30, 36
- Primary #494d54 · RGB 73, 77, 84
- Muted ink #565b63 · RGB 86, 91, 99
- Border #dee0e3 · RGB 222, 224, 227
- Accent #eaedf1 · RGB 234, 237, 241
- Background #f9fafb · RGB 249, 250, 251

## Graphite light

- Ring · #1b1e24 → #292e36 → #494d54 → #565b63
- Sphere · #eaedf1 → #494d54 → #565b63 → #292e36 → #1b1e24
- Sweep · #565b63 → #494d54 → #494d54 → #494d54 → #252930
- Arc · #565b63 → #494d54
- Satellite · #565b63 → #494d54 → #252930

| Role                       | OKLCH                  | HEX     | RGB           |
| -------------------------- | ---------------------- | ------- | ------------- |
| background                 | oklch(0.985 0.002 260) | #f9fafb | 249, 250, 251 |
| foreground                 | oklch(0.235 0.012 260) | #1b1e24 | 27, 30, 36    |
| card                       | oklch(0.998 0.001 260) | #fefeff | 254, 254, 255 |
| card-foreground            | oklch(0.235 0.012 260) | #1b1e24 | 27, 30, 36    |
| popover                    | oklch(0.998 0.001 260) | #fefeff | 254, 254, 255 |
| popover-foreground         | oklch(0.235 0.012 260) | #1b1e24 | 27, 30, 36    |
| primary                    | oklch(0.42 0.012 260)  | #494d54 | 73, 77, 84    |
| primary-foreground         | oklch(0.985 0.002 260) | #f9fafb | 249, 250, 251 |
| secondary                  | oklch(0.955 0.004 260) | #eef0f3 | 238, 240, 243 |
| secondary-foreground       | oklch(0.3 0.015 260)   | #292e36 | 41, 46, 54    |
| muted                      | oklch(0.955 0.003 260) | #eff0f2 | 239, 240, 242 |
| muted-foreground           | oklch(0.47 0.015 260)  | #565b63 | 86, 91, 99    |
| accent                     | oklch(0.945 0.006 260) | #eaedf1 | 234, 237, 241 |
| accent-foreground          | oklch(0.28 0.015 260)  | #252930 | 37, 41, 48    |
| destructive                | oklch(0.5 0.2 27)      | #bb0916 | 187, 9, 22    |
| destructive-foreground     | oklch(0.985 0.002 260) | #f9fafb | 249, 250, 251 |
| success                    | oklch(0.52 0.12 150)   | #287c42 | 40, 124, 66   |
| success-foreground         | oklch(0.985 0.002 260) | #f9fafb | 249, 250, 251 |
| warning                    | oklch(0.63 0.12 85)    | #aa821e | 170, 130, 30  |
| progress                   | oklch(0.58 0.14 45)    | #bc5a29 | 188, 90, 41   |
| warning-foreground         | oklch(0.24 0.03 85)    | #261e0e | 38, 30, 14    |
| border                     | oklch(0.905 0.005 260) | #dee0e3 | 222, 224, 227 |
| input                      | oklch(0.905 0.005 260) | #dee0e3 | 222, 224, 227 |
| ring                       | oklch(0.42 0.012 260)  | #494d54 | 73, 77, 84    |
| sidebar                    | oklch(0.965 0.003 260) | #f2f3f5 | 242, 243, 245 |
| sidebar-foreground         | oklch(0.235 0.012 260) | #1b1e24 | 27, 30, 36    |
| sidebar-primary            | oklch(0.42 0.012 260)  | #494d54 | 73, 77, 84    |
| sidebar-primary-foreground | oklch(0.985 0.002 260) | #f9fafb | 249, 250, 251 |
| sidebar-accent             | oklch(0.945 0.006 260) | #eaedf1 | 234, 237, 241 |
| sidebar-accent-foreground  | oklch(0.28 0.015 260)  | #252930 | 37, 41, 48    |
| sidebar-border             | oklch(0.905 0.005 260) | #dee0e3 | 222, 224, 227 |
| sidebar-ring               | oklch(0.42 0.012 260)  | #494d54 | 73, 77, 84    |
| chart-1                    | oklch(0.55 0.16 40)    | #bb4717 | 187, 71, 23   |
| chart-2                    | oklch(0.55 0.16 255)   | #2171cc | 33, 113, 204  |
| chart-3                    | oklch(0.6 0.14 150)    | #319751 | 49, 151, 81   |
| chart-4                    | oklch(0.62 0.14 85)    | #ac7d00 | 172, 125, 0   |
| chart-5                    | oklch(0.55 0.02 260)   | #6b727e | 107, 114, 126 |
| panel-border-color         | oklch(0.905 0.005 260) | #dee0e3 | 222, 224, 227 |
| sidebar-rule-color         | oklch(0.905 0.005 260) | #dee0e3 | 222, 224, 227 |
| focus-ring                 | oklch(0.42 0.012 260)  | #494d54 | 73, 77, 84    |
| focus-keyline              | oklch(0.985 0.002 260) | #f9fafb | 249, 250, 251 |

## Graphite dark

- Ring · #e5e8ec → #dcdee2 → #d4d8dd → #95989f
- Sphere · #2b2e33 → #d4d8dd → #95989f → #dcdee2 → #e5e8ec
- Sweep · #95989f → #d4d8dd → #d4d8dd → #d4d8dd → #e5e8ec
- Arc · #95989f → #d4d8dd
- Satellite · #95989f → #d4d8dd → #e5e8ec

| Role                       | OKLCH                  | HEX     | RGB           |
| -------------------------- | ---------------------- | ------- | ------------- |
| background                 | oklch(0.165 0.005 260) | #0d0e11 | 13, 14, 17    |
| foreground                 | oklch(0.93 0.006 260)  | #e5e8ec | 229, 232, 236 |
| card                       | oklch(0.2 0.007 260)   | #141619 | 20, 22, 25    |
| card-foreground            | oklch(0.93 0.006 260)  | #e5e8ec | 229, 232, 236 |
| popover                    | oklch(0.21 0.007 260)  | #16181c | 22, 24, 28    |
| popover-foreground         | oklch(0.93 0.006 260)  | #e5e8ec | 229, 232, 236 |
| primary                    | oklch(0.88 0.008 260)  | #d4d8dd | 212, 216, 221 |
| primary-foreground         | oklch(0.2 0.012 260)   | #13161c | 19, 22, 28    |
| secondary                  | oklch(0.27 0.008 260)  | #24272a | 36, 39, 42    |
| secondary-foreground       | oklch(0.9 0.006 260)   | #dcdee2 | 220, 222, 226 |
| muted                      | oklch(0.25 0.007 260)  | #202225 | 32, 34, 37    |
| muted-foreground           | oklch(0.68 0.01 260)   | #95989f | 149, 152, 159 |
| accent                     | oklch(0.3 0.01 260)    | #2b2e33 | 43, 46, 51    |
| accent-foreground          | oklch(0.93 0.006 260)  | #e5e8ec | 229, 232, 236 |
| destructive                | oklch(0.55 0.19 27)    | #c9302d | 201, 48, 45   |
| destructive-foreground     | oklch(0.985 0.002 260) | #f9fafb | 249, 250, 251 |
| success                    | oklch(0.7 0.13 150)    | #5cb572 | 92, 181, 114  |
| success-foreground         | oklch(0.2 0.03 150)    | #0c1a0f | 12, 26, 15    |
| warning                    | oklch(0.78 0.13 85)    | #ddb049 | 221, 176, 73  |
| progress                   | oklch(0.72 0.14 45)    | #eb8656 | 235, 134, 86  |
| warning-foreground         | oklch(0.24 0.03 85)    | #261e0e | 38, 30, 14    |
| border                     | oklch(0.31 0.008 260)  | #2e3034 | 46, 48, 52    |
| input                      | oklch(0.31 0.008 260)  | #2e3034 | 46, 48, 52    |
| ring                       | oklch(0.88 0.008 260)  | #d4d8dd | 212, 216, 221 |
| sidebar                    | oklch(0.185 0.007 260) | #111316 | 17, 19, 22    |
| sidebar-foreground         | oklch(0.93 0.006 260)  | #e5e8ec | 229, 232, 236 |
| sidebar-primary            | oklch(0.88 0.008 260)  | #d4d8dd | 212, 216, 221 |
| sidebar-primary-foreground | oklch(0.2 0.012 260)   | #13161c | 19, 22, 28    |
| sidebar-accent             | oklch(0.3 0.01 260)    | #2b2e33 | 43, 46, 51    |
| sidebar-accent-foreground  | oklch(0.93 0.006 260)  | #e5e8ec | 229, 232, 236 |
| sidebar-border             | oklch(0.31 0.008 260)  | #2e3034 | 46, 48, 52    |
| sidebar-ring               | oklch(0.88 0.008 260)  | #d4d8dd | 212, 216, 221 |
| chart-1                    | oklch(0.7 0.15 40)     | #eb7a52 | 235, 122, 82  |
| chart-2                    | oklch(0.7 0.15 255)    | #59a0f9 | 89, 160, 249  |
| chart-3                    | oklch(0.72 0.14 150)   | #5bbd74 | 91, 189, 116  |
| chart-4                    | oklch(0.78 0.14 85)    | #e0af3b | 224, 175, 59  |
| chart-5                    | oklch(0.72 0.02 260)   | #9da5b1 | 157, 165, 177 |
| panel-border-color         | oklch(0.31 0.008 260)  | #2e3034 | 46, 48, 52    |
| sidebar-rule-color         | oklch(0.31 0.008 260)  | #2e3034 | 46, 48, 52    |
| focus-ring                 | oklch(0.88 0.008 260)  | #d4d8dd | 212, 216, 221 |
| focus-keyline              | oklch(0.165 0.005 260) | #0d0e11 | 13, 14, 17    |

## Terracotta light

- Ring · #271b17 → #3f271e → #b13e06 → #685650
- Sphere · #fae9e3 → #b13e06 → #685650 → #3f271e → #271b17
- Sweep · #685650 → #b13e06 → #b13e06 → #b13e06 → #3a221a
- Arc · #685650 → #b13e06
- Satellite · #685650 → #b13e06 → #3a221a

| Role                       | OKLCH                 | HEX     | RGB           |
| -------------------------- | --------------------- | ------- | ------------- |
| background                 | oklch(0.982 0.006 40) | #fdf8f6 | 253, 248, 246 |
| foreground                 | oklch(0.235 0.02 40)  | #271b17 | 39, 27, 23    |
| card                       | oklch(0.997 0.002 40) | #fffefd | 255, 254, 253 |
| card-foreground            | oklch(0.235 0.02 40)  | #271b17 | 39, 27, 23    |
| popover                    | oklch(0.997 0.002 40) | #fffefd | 255, 254, 253 |
| popover-foreground         | oklch(0.235 0.02 40)  | #271b17 | 39, 27, 23    |
| primary                    | oklch(0.52 0.16 40)   | #b13e06 | 177, 62, 6    |
| primary-foreground         | oklch(0.985 0.004 40) | #fdf9f8 | 253, 249, 248 |
| secondary                  | oklch(0.955 0.014 40) | #f9ede9 | 249, 237, 233 |
| secondary-foreground       | oklch(0.3 0.04 40)    | #3f271e | 63, 39, 30    |
| muted                      | oklch(0.955 0.01 40)  | #f7eeeb | 247, 238, 235 |
| muted-foreground           | oklch(0.47 0.025 40)  | #685650 | 104, 86, 80   |
| accent                     | oklch(0.945 0.02 40)  | #fae9e3 | 250, 233, 227 |
| accent-foreground          | oklch(0.28 0.04 40)   | #3a221a | 58, 34, 26    |
| destructive                | oklch(0.5 0.2 27)     | #bb0916 | 187, 9, 22    |
| destructive-foreground     | oklch(0.985 0.004 40) | #fdf9f8 | 253, 249, 248 |
| success                    | oklch(0.52 0.12 150)  | #287c42 | 40, 124, 66   |
| success-foreground         | oklch(0.985 0.004 40) | #fdf9f8 | 253, 249, 248 |
| warning                    | oklch(0.63 0.12 85)   | #aa821e | 170, 130, 30  |
| progress                   | oklch(0.58 0.14 45)   | #bc5a29 | 188, 90, 41   |
| warning-foreground         | oklch(0.24 0.03 85)   | #261e0e | 38, 30, 14    |
| border                     | oklch(0.905 0.012 40) | #e7ddda | 231, 221, 218 |
| input                      | oklch(0.905 0.012 40) | #e7ddda | 231, 221, 218 |
| ring                       | oklch(0.52 0.16 40)   | #b13e06 | 177, 62, 6    |
| sidebar                    | oklch(0.967 0.008 40) | #f9f2f0 | 249, 242, 240 |
| sidebar-foreground         | oklch(0.235 0.02 40)  | #271b17 | 39, 27, 23    |
| sidebar-primary            | oklch(0.52 0.16 40)   | #b13e06 | 177, 62, 6    |
| sidebar-primary-foreground | oklch(0.985 0.004 40) | #fdf9f8 | 253, 249, 248 |
| sidebar-accent             | oklch(0.945 0.02 40)  | #fae9e3 | 250, 233, 227 |
| sidebar-accent-foreground  | oklch(0.28 0.04 40)   | #3a221a | 58, 34, 26    |
| sidebar-border             | oklch(0.905 0.012 40) | #e7ddda | 231, 221, 218 |
| sidebar-ring               | oklch(0.52 0.16 40)   | #b13e06 | 177, 62, 6    |
| chart-1                    | oklch(0.55 0.16 40)   | #bb4717 | 187, 71, 23   |
| chart-2                    | oklch(0.55 0.16 255)  | #2171cc | 33, 113, 204  |
| chart-3                    | oklch(0.6 0.14 150)   | #319751 | 49, 151, 81   |
| chart-4                    | oklch(0.62 0.14 85)   | #ac7d00 | 172, 125, 0   |
| chart-5                    | oklch(0.55 0.02 260)  | #6b727e | 107, 114, 126 |
| panel-border-color         | oklch(0.905 0.012 40) | #e7ddda | 231, 221, 218 |
| sidebar-rule-color         | oklch(0.905 0.012 40) | #e7ddda | 231, 221, 218 |
| focus-ring                 | oklch(0.52 0.16 40)   | #b13e06 | 177, 62, 6    |
| focus-keyline              | oklch(0.982 0.006 40) | #fdf8f6 | 253, 248, 246 |

## Terracotta dark

- Ring · #ede6e4 → #e3dcda → #f28058 → #a19591
- Sphere · #372b26 → #f28058 → #a19591 → #e3dcda → #ede6e4
- Sweep · #a19591 → #f28058 → #f28058 → #f28058 → #ede6e4
- Arc · #a19591 → #f28058
- Satellite · #a19591 → #f28058 → #ede6e4

| Role                       | OKLCH                 | HEX     | RGB           |
| -------------------------- | --------------------- | ------- | ------------- |
| background                 | oklch(0.165 0.01 40)  | #120d0b | 18, 13, 11    |
| foreground                 | oklch(0.93 0.008 40)  | #ede6e4 | 237, 230, 228 |
| card                       | oklch(0.2 0.012 40)   | #1b1412 | 27, 20, 18    |
| card-foreground            | oklch(0.93 0.008 40)  | #ede6e4 | 237, 230, 228 |
| popover                    | oklch(0.21 0.012 40)  | #1d1714 | 29, 23, 20    |
| popover-foreground         | oklch(0.93 0.008 40)  | #ede6e4 | 237, 230, 228 |
| primary                    | oklch(0.72 0.15 40)   | #f28058 | 242, 128, 88  |
| primary-foreground         | oklch(0.2 0.03 40)    | #22110b | 34, 17, 11    |
| secondary                  | oklch(0.27 0.014 40)  | #2d2421 | 45, 36, 33    |
| secondary-foreground       | oklch(0.9 0.008 40)   | #e3dcda | 227, 220, 218 |
| muted                      | oklch(0.25 0.012 40)  | #27201d | 39, 32, 29    |
| muted-foreground           | oklch(0.68 0.015 40)  | #a19591 | 161, 149, 145 |
| accent                     | oklch(0.3 0.02 40)    | #372b26 | 55, 43, 38    |
| accent-foreground          | oklch(0.93 0.008 40)  | #ede6e4 | 237, 230, 228 |
| destructive                | oklch(0.55 0.19 27)   | #c9302d | 201, 48, 45   |
| destructive-foreground     | oklch(0.985 0.004 40) | #fdf9f8 | 253, 249, 248 |
| success                    | oklch(0.7 0.13 150)   | #5cb572 | 92, 181, 114  |
| success-foreground         | oklch(0.2 0.03 150)   | #0c1a0f | 12, 26, 15    |
| warning                    | oklch(0.78 0.13 85)   | #ddb049 | 221, 176, 73  |
| progress                   | oklch(0.72 0.14 45)   | #eb8656 | 235, 134, 86  |
| warning-foreground         | oklch(0.24 0.03 85)   | #261e0e | 38, 30, 14    |
| border                     | oklch(0.31 0.012 40)  | #362e2c | 54, 46, 44    |
| input                      | oklch(0.31 0.012 40)  | #362e2c | 54, 46, 44    |
| ring                       | oklch(0.72 0.15 40)   | #f28058 | 242, 128, 88  |
| sidebar                    | oklch(0.185 0.012 40) | #18110f | 24, 17, 15    |
| sidebar-foreground         | oklch(0.93 0.008 40)  | #ede6e4 | 237, 230, 228 |
| sidebar-primary            | oklch(0.72 0.15 40)   | #f28058 | 242, 128, 88  |
| sidebar-primary-foreground | oklch(0.2 0.03 40)    | #22110b | 34, 17, 11    |
| sidebar-accent             | oklch(0.3 0.02 40)    | #372b26 | 55, 43, 38    |
| sidebar-accent-foreground  | oklch(0.93 0.008 40)  | #ede6e4 | 237, 230, 228 |
| sidebar-border             | oklch(0.31 0.012 40)  | #362e2c | 54, 46, 44    |
| sidebar-ring               | oklch(0.72 0.15 40)   | #f28058 | 242, 128, 88  |
| chart-1                    | oklch(0.7 0.15 40)    | #eb7a52 | 235, 122, 82  |
| chart-2                    | oklch(0.7 0.15 255)   | #59a0f9 | 89, 160, 249  |
| chart-3                    | oklch(0.72 0.14 150)  | #5bbd74 | 91, 189, 116  |
| chart-4                    | oklch(0.78 0.14 85)   | #e0af3b | 224, 175, 59  |
| chart-5                    | oklch(0.72 0.02 260)  | #9da5b1 | 157, 165, 177 |
| panel-border-color         | oklch(0.31 0.012 40)  | #362e2c | 54, 46, 44    |
| sidebar-rule-color         | oklch(0.31 0.012 40)  | #362e2c | 54, 46, 44    |
| focus-ring                 | oklch(0.72 0.15 40)   | #f28058 | 242, 128, 88  |
| focus-keyline              | oklch(0.165 0.01 40)  | #120d0b | 18, 13, 11    |

## Blue light

- Ring · #181f28 → #202f42 → #0f64bf → #525c69
- Sphere · #e4eefa → #0f64bf → #525c69 → #202f42 → #181f28
- Sweep · #525c69 → #0f64bf → #0f64bf → #0f64bf → #1b2a3c
- Arc · #525c69 → #0f64bf
- Satellite · #525c69 → #0f64bf → #1b2a3c

| Role                       | OKLCH                  | HEX     | RGB           |
| -------------------------- | ---------------------- | ------- | ------------- |
| background                 | oklch(0.982 0.006 255) | #f6f9fd | 246, 249, 253 |
| foreground                 | oklch(0.235 0.02 255)  | #181f28 | 24, 31, 40    |
| card                       | oklch(0.997 0.002 255) | #fdfeff | 253, 254, 255 |
| card-foreground            | oklch(0.235 0.02 255)  | #181f28 | 24, 31, 40    |
| popover                    | oklch(0.997 0.002 255) | #fdfeff | 253, 254, 255 |
| popover-foreground         | oklch(0.235 0.02 255)  | #181f28 | 24, 31, 40    |
| primary                    | oklch(0.51 0.16 255)   | #0f64bf | 15, 100, 191  |
| primary-foreground         | oklch(0.985 0.004 255) | #f8fafd | 248, 250, 253 |
| secondary                  | oklch(0.955 0.014 255) | #eaf1fa | 234, 241, 250 |
| secondary-foreground       | oklch(0.3 0.04 255)    | #202f42 | 32, 47, 66    |
| muted                      | oklch(0.955 0.01 255)  | #ecf1f7 | 236, 241, 247 |
| muted-foreground           | oklch(0.47 0.025 255)  | #525c69 | 82, 92, 105   |
| accent                     | oklch(0.945 0.02 255)  | #e4eefa | 228, 238, 250 |
| accent-foreground          | oklch(0.28 0.04 255)   | #1b2a3c | 27, 42, 60    |
| destructive                | oklch(0.5 0.2 27)      | #bb0916 | 187, 9, 22    |
| destructive-foreground     | oklch(0.985 0.004 255) | #f8fafd | 248, 250, 253 |
| success                    | oklch(0.52 0.12 150)   | #287c42 | 40, 124, 66   |
| success-foreground         | oklch(0.985 0.004 255) | #f8fafd | 248, 250, 253 |
| warning                    | oklch(0.63 0.12 85)    | #aa821e | 170, 130, 30  |
| progress                   | oklch(0.58 0.14 45)    | #bc5a29 | 188, 90, 41   |
| warning-foreground         | oklch(0.24 0.03 85)    | #261e0e | 38, 30, 14    |
| border                     | oklch(0.905 0.012 255) | #dae0e8 | 218, 224, 232 |
| input                      | oklch(0.905 0.012 255) | #dae0e8 | 218, 224, 232 |
| ring                       | oklch(0.51 0.16 255)   | #0f64bf | 15, 100, 191  |
| sidebar                    | oklch(0.967 0.008 255) | #f1f4fa | 241, 244, 250 |
| sidebar-foreground         | oklch(0.235 0.02 255)  | #181f28 | 24, 31, 40    |
| sidebar-primary            | oklch(0.51 0.16 255)   | #0f64bf | 15, 100, 191  |
| sidebar-primary-foreground | oklch(0.985 0.004 255) | #f8fafd | 248, 250, 253 |
| sidebar-accent             | oklch(0.945 0.02 255)  | #e4eefa | 228, 238, 250 |
| sidebar-accent-foreground  | oklch(0.28 0.04 255)   | #1b2a3c | 27, 42, 60    |
| sidebar-border             | oklch(0.905 0.012 255) | #dae0e8 | 218, 224, 232 |
| sidebar-ring               | oklch(0.51 0.16 255)   | #0f64bf | 15, 100, 191  |
| chart-1                    | oklch(0.55 0.16 40)    | #bb4717 | 187, 71, 23   |
| chart-2                    | oklch(0.55 0.16 255)   | #2171cc | 33, 113, 204  |
| chart-3                    | oklch(0.6 0.14 150)    | #319751 | 49, 151, 81   |
| chart-4                    | oklch(0.62 0.14 85)    | #ac7d00 | 172, 125, 0   |
| chart-5                    | oklch(0.55 0.02 260)   | #6b727e | 107, 114, 126 |
| panel-border-color         | oklch(0.905 0.012 255) | #dae0e8 | 218, 224, 232 |
| sidebar-rule-color         | oklch(0.905 0.012 255) | #dae0e8 | 218, 224, 232 |
| focus-ring                 | oklch(0.51 0.16 255)   | #0f64bf | 15, 100, 191  |
| focus-keyline              | oklch(0.982 0.006 255) | #f6f9fd | 246, 249, 253 |

## Blue dark

- Ring · #e4e8ed → #dadee3 → #5fa7ff → #9299a2
- Sphere · #272e38 → #5fa7ff → #9299a2 → #dadee3 → #e4e8ed
- Sweep · #9299a2 → #5fa7ff → #5fa7ff → #5fa7ff → #e4e8ed
- Arc · #9299a2 → #5fa7ff
- Satellite · #9299a2 → #5fa7ff → #e4e8ed

| Role                       | OKLCH                  | HEX     | RGB           |
| -------------------------- | ---------------------- | ------- | ------------- |
| background                 | oklch(0.165 0.01 255)  | #0b0f13 | 11, 15, 19    |
| foreground                 | oklch(0.93 0.008 255)  | #e4e8ed | 228, 232, 237 |
| card                       | oklch(0.2 0.012 255)   | #12161b | 18, 22, 27    |
| card-foreground            | oklch(0.93 0.008 255)  | #e4e8ed | 228, 232, 237 |
| popover                    | oklch(0.21 0.012 255)  | #15191e | 21, 25, 30    |
| popover-foreground         | oklch(0.93 0.008 255)  | #e4e8ed | 228, 232, 237 |
| primary                    | oklch(0.72 0.15 255)   | #5fa7ff | 95, 167, 255  |
| primary-foreground         | oklch(0.2 0.03 255)    | #0c1723 | 12, 23, 35    |
| secondary                  | oklch(0.27 0.014 255)  | #22272d | 34, 39, 45    |
| secondary-foreground       | oklch(0.9 0.008 255)   | #dadee3 | 218, 222, 227 |
| muted                      | oklch(0.25 0.012 255)  | #1e2227 | 30, 34, 39    |
| muted-foreground           | oklch(0.68 0.015 255)  | #9299a2 | 146, 153, 162 |
| accent                     | oklch(0.3 0.02 255)    | #272e38 | 39, 46, 56    |
| accent-foreground          | oklch(0.93 0.008 255)  | #e4e8ed | 228, 232, 237 |
| destructive                | oklch(0.55 0.19 27)    | #c9302d | 201, 48, 45   |
| destructive-foreground     | oklch(0.985 0.004 255) | #f8fafd | 248, 250, 253 |
| success                    | oklch(0.7 0.13 150)    | #5cb572 | 92, 181, 114  |
| success-foreground         | oklch(0.2 0.03 150)    | #0c1a0f | 12, 26, 15    |
| warning                    | oklch(0.78 0.13 85)    | #ddb049 | 221, 176, 73  |
| progress                   | oklch(0.72 0.14 45)    | #eb8656 | 235, 134, 86  |
| warning-foreground         | oklch(0.24 0.03 85)    | #261e0e | 38, 30, 14    |
| border                     | oklch(0.31 0.012 255)  | #2c3136 | 44, 49, 54    |
| input                      | oklch(0.31 0.012 255)  | #2c3136 | 44, 49, 54    |
| ring                       | oklch(0.72 0.15 255)   | #5fa7ff | 95, 167, 255  |
| sidebar                    | oklch(0.185 0.012 255) | #0f1318 | 15, 19, 24    |
| sidebar-foreground         | oklch(0.93 0.008 255)  | #e4e8ed | 228, 232, 237 |
| sidebar-primary            | oklch(0.72 0.15 255)   | #5fa7ff | 95, 167, 255  |
| sidebar-primary-foreground | oklch(0.2 0.03 255)    | #0c1723 | 12, 23, 35    |
| sidebar-accent             | oklch(0.3 0.02 255)    | #272e38 | 39, 46, 56    |
| sidebar-accent-foreground  | oklch(0.93 0.008 255)  | #e4e8ed | 228, 232, 237 |
| sidebar-border             | oklch(0.31 0.012 255)  | #2c3136 | 44, 49, 54    |
| sidebar-ring               | oklch(0.72 0.15 255)   | #5fa7ff | 95, 167, 255  |
| chart-1                    | oklch(0.7 0.15 40)     | #eb7a52 | 235, 122, 82  |
| chart-2                    | oklch(0.7 0.15 255)    | #59a0f9 | 89, 160, 249  |
| chart-3                    | oklch(0.72 0.14 150)   | #5bbd74 | 91, 189, 116  |
| chart-4                    | oklch(0.78 0.14 85)    | #e0af3b | 224, 175, 59  |
| chart-5                    | oklch(0.72 0.02 260)   | #9da5b1 | 157, 165, 177 |
| panel-border-color         | oklch(0.31 0.012 255)  | #2c3136 | 44, 49, 54    |
| sidebar-rule-color         | oklch(0.31 0.012 255)  | #2c3136 | 44, 49, 54    |
| focus-ring                 | oklch(0.72 0.15 255)   | #5fa7ff | 95, 167, 255  |
| focus-keyline              | oklch(0.165 0.01 255)  | #0b0f13 | 11, 15, 19    |

## Lime light

- Ring · #1c2015 → #29311b → #507000 → #575d4e
- Sphere · #eaefe1 → #507000 → #575d4e → #29311b → #1c2015
- Sweep · #575d4e → #507000 → #507000 → #507000 → #242c16
- Arc · #575d4e → #507000
- Satellite · #575d4e → #507000 → #242c16

| Role                       | OKLCH                  | HEX     | RGB           |
| -------------------------- | ---------------------- | ------- | ------------- |
| background                 | oklch(0.982 0.006 125) | #f8faf5 | 248, 250, 245 |
| foreground                 | oklch(0.235 0.02 125)  | #1c2015 | 28, 32, 21    |
| card                       | oklch(0.997 0.002 125) | #fefefd | 254, 254, 253 |
| card-foreground            | oklch(0.235 0.02 125)  | #1c2015 | 28, 32, 21    |
| popover                    | oklch(0.997 0.002 125) | #fefefd | 254, 254, 253 |
| popover-foreground         | oklch(0.235 0.02 125)  | #1c2015 | 28, 32, 21    |
| primary                    | oklch(0.5 0.15 125)    | #507000 | 80, 112, 0    |
| primary-foreground         | oklch(0.985 0.004 125) | #f9fbf8 | 249, 251, 248 |
| secondary                  | oklch(0.955 0.014 125) | #eef2e8 | 238, 242, 232 |
| secondary-foreground       | oklch(0.3 0.04 125)    | #29311b | 41, 49, 27    |
| muted                      | oklch(0.955 0.01 125)  | #eef1ea | 238, 241, 234 |
| muted-foreground           | oklch(0.47 0.025 125)  | #575d4e | 87, 93, 78    |
| accent                     | oklch(0.945 0.02 125)  | #eaefe1 | 234, 239, 225 |
| accent-foreground          | oklch(0.28 0.04 125)   | #242c16 | 36, 44, 22    |
| destructive                | oklch(0.5 0.2 27)      | #bb0916 | 187, 9, 22    |
| destructive-foreground     | oklch(0.985 0.004 125) | #f9fbf8 | 249, 251, 248 |
| success                    | oklch(0.52 0.12 150)   | #287c42 | 40, 124, 66   |
| success-foreground         | oklch(0.985 0.004 125) | #f9fbf8 | 249, 251, 248 |
| warning                    | oklch(0.63 0.12 85)    | #aa821e | 170, 130, 30  |
| progress                   | oklch(0.58 0.14 45)    | #bc5a29 | 188, 90, 41   |
| warning-foreground         | oklch(0.24 0.03 85)    | #261e0e | 38, 30, 14    |
| border                     | oklch(0.905 0.012 125) | #dee1d9 | 222, 225, 217 |
| input                      | oklch(0.905 0.012 125) | #dee1d9 | 222, 225, 217 |
| ring                       | oklch(0.5 0.15 125)    | #507000 | 80, 112, 0    |
| sidebar                    | oklch(0.967 0.008 125) | #f3f5ef | 243, 245, 239 |
| sidebar-foreground         | oklch(0.235 0.02 125)  | #1c2015 | 28, 32, 21    |
| sidebar-primary            | oklch(0.5 0.15 125)    | #507000 | 80, 112, 0    |
| sidebar-primary-foreground | oklch(0.985 0.004 125) | #f9fbf8 | 249, 251, 248 |
| sidebar-accent             | oklch(0.945 0.02 125)  | #eaefe1 | 234, 239, 225 |
| sidebar-accent-foreground  | oklch(0.28 0.04 125)   | #242c16 | 36, 44, 22    |
| sidebar-border             | oklch(0.905 0.012 125) | #dee1d9 | 222, 225, 217 |
| sidebar-ring               | oklch(0.5 0.15 125)    | #507000 | 80, 112, 0    |
| chart-1                    | oklch(0.55 0.16 40)    | #bb4717 | 187, 71, 23   |
| chart-2                    | oklch(0.55 0.16 255)   | #2171cc | 33, 113, 204  |
| chart-3                    | oklch(0.6 0.14 150)    | #319751 | 49, 151, 81   |
| chart-4                    | oklch(0.62 0.14 85)    | #ac7d00 | 172, 125, 0   |
| chart-5                    | oklch(0.55 0.02 260)   | #6b727e | 107, 114, 126 |
| panel-border-color         | oklch(0.905 0.012 125) | #dee1d9 | 222, 225, 217 |
| sidebar-rule-color         | oklch(0.905 0.012 125) | #dee1d9 | 222, 225, 217 |
| focus-ring                 | oklch(0.5 0.15 125)    | #507000 | 80, 112, 0    |
| focus-keyline              | oklch(0.982 0.006 125) | #f8faf5 | 248, 250, 245 |

## Lime dark

- Ring · #e6e9e3 → #dddfd9 → #97bf3e → #969a90
- Sphere · #2b3025 → #97bf3e → #969a90 → #dddfd9 → #e6e9e3
- Sweep · #969a90 → #97bf3e → #97bf3e → #97bf3e → #e6e9e3
- Arc · #969a90 → #97bf3e
- Satellite · #969a90 → #97bf3e → #e6e9e3

| Role                       | OKLCH                  | HEX     | RGB           |
| -------------------------- | ---------------------- | ------- | ------------- |
| background                 | oklch(0.165 0.01 125)  | #0d0f0a | 13, 15, 10    |
| foreground                 | oklch(0.93 0.008 125)  | #e6e9e3 | 230, 233, 227 |
| card                       | oklch(0.2 0.012 125)   | #151711 | 21, 23, 17    |
| card-foreground            | oklch(0.93 0.008 125)  | #e6e9e3 | 230, 233, 227 |
| popover                    | oklch(0.21 0.012 125)  | #171913 | 23, 25, 19    |
| popover-foreground         | oklch(0.93 0.008 125)  | #e6e9e3 | 230, 233, 227 |
| primary                    | oklch(0.75 0.16 125)   | #97bf3e | 151, 191, 62  |
| primary-foreground         | oklch(0.2 0.03 125)    | #131809 | 19, 24, 9     |
| secondary                  | oklch(0.27 0.014 125)  | #252820 | 37, 40, 32    |
| secondary-foreground       | oklch(0.9 0.008 125)   | #dddfd9 | 221, 223, 217 |
| muted                      | oklch(0.25 0.012 125)  | #20231c | 32, 35, 28    |
| muted-foreground           | oklch(0.68 0.015 125)  | #969a90 | 150, 154, 144 |
| accent                     | oklch(0.3 0.02 125)    | #2b3025 | 43, 48, 37    |
| accent-foreground          | oklch(0.93 0.008 125)  | #e6e9e3 | 230, 233, 227 |
| destructive                | oklch(0.55 0.19 27)    | #c9302d | 201, 48, 45   |
| destructive-foreground     | oklch(0.985 0.004 125) | #f9fbf8 | 249, 251, 248 |
| success                    | oklch(0.7 0.13 150)    | #5cb572 | 92, 181, 114  |
| success-foreground         | oklch(0.2 0.03 150)    | #0c1a0f | 12, 26, 15    |
| warning                    | oklch(0.78 0.13 85)    | #ddb049 | 221, 176, 73  |
| progress                   | oklch(0.72 0.14 45)    | #eb8656 | 235, 134, 86  |
| warning-foreground         | oklch(0.24 0.03 85)    | #261e0e | 38, 30, 14    |
| border                     | oklch(0.31 0.012 125)  | #2f312b | 47, 49, 43    |
| input                      | oklch(0.31 0.012 125)  | #2f312b | 47, 49, 43    |
| ring                       | oklch(0.75 0.16 125)   | #97bf3e | 151, 191, 62  |
| sidebar                    | oklch(0.185 0.012 125) | #11140e | 17, 20, 14    |
| sidebar-foreground         | oklch(0.93 0.008 125)  | #e6e9e3 | 230, 233, 227 |
| sidebar-primary            | oklch(0.75 0.16 125)   | #97bf3e | 151, 191, 62  |
| sidebar-primary-foreground | oklch(0.2 0.03 125)    | #131809 | 19, 24, 9     |
| sidebar-accent             | oklch(0.3 0.02 125)    | #2b3025 | 43, 48, 37    |
| sidebar-accent-foreground  | oklch(0.93 0.008 125)  | #e6e9e3 | 230, 233, 227 |
| sidebar-border             | oklch(0.31 0.012 125)  | #2f312b | 47, 49, 43    |
| sidebar-ring               | oklch(0.75 0.16 125)   | #97bf3e | 151, 191, 62  |
| chart-1                    | oklch(0.7 0.15 40)     | #eb7a52 | 235, 122, 82  |
| chart-2                    | oklch(0.7 0.15 255)    | #59a0f9 | 89, 160, 249  |
| chart-3                    | oklch(0.72 0.14 150)   | #5bbd74 | 91, 189, 116  |
| chart-4                    | oklch(0.78 0.14 85)    | #e0af3b | 224, 175, 59  |
| chart-5                    | oklch(0.72 0.02 260)   | #9da5b1 | 157, 165, 177 |
| panel-border-color         | oklch(0.31 0.012 125)  | #2f312b | 47, 49, 43    |
| sidebar-rule-color         | oklch(0.31 0.012 125)  | #2f312b | 47, 49, 43    |
| focus-ring                 | oklch(0.75 0.16 125)   | #97bf3e | 151, 191, 62  |
| focus-keyline              | oklch(0.165 0.01 125)  | #0d0f0a | 13, 15, 10    |

## Violet light

- Ring · #1f1c27 → #2f2a40 → #7250ba → #5b5868
- Sphere · #edeaf9 → #7250ba → #5b5868 → #2f2a40 → #1f1c27
- Sweep · #5b5868 → #7250ba → #7250ba → #7250ba → #2a253b
- Arc · #5b5868 → #7250ba
- Satellite · #5b5868 → #7250ba → #2a253b

| Role                       | OKLCH                  | HEX     | RGB           |
| -------------------------- | ---------------------- | ------- | ------------- |
| background                 | oklch(0.982 0.006 295) | #f9f8fd | 249, 248, 253 |
| foreground                 | oklch(0.235 0.02 295)  | #1f1c27 | 31, 28, 39    |
| card                       | oklch(0.997 0.002 295) | #fefeff | 254, 254, 255 |
| card-foreground            | oklch(0.235 0.02 295)  | #1f1c27 | 31, 28, 39    |
| popover                    | oklch(0.997 0.002 295) | #fefeff | 254, 254, 255 |
| popover-foreground         | oklch(0.235 0.02 295)  | #1f1c27 | 31, 28, 39    |
| primary                    | oklch(0.52 0.16 295)   | #7250ba | 114, 80, 186  |
| primary-foreground         | oklch(0.985 0.004 295) | #fafafd | 250, 250, 253 |
| secondary                  | oklch(0.955 0.014 295) | #f0eef9 | 240, 238, 249 |
| secondary-foreground       | oklch(0.3 0.04 295)    | #2f2a40 | 47, 42, 64    |
| muted                      | oklch(0.955 0.01 295)  | #f0eff6 | 240, 239, 246 |
| muted-foreground           | oklch(0.47 0.025 295)  | #5b5868 | 91, 88, 104   |
| accent                     | oklch(0.945 0.02 295)  | #edeaf9 | 237, 234, 249 |
| accent-foreground          | oklch(0.28 0.04 295)   | #2a253b | 42, 37, 59    |
| destructive                | oklch(0.5 0.2 27)      | #bb0916 | 187, 9, 22    |
| destructive-foreground     | oklch(0.985 0.004 295) | #fafafd | 250, 250, 253 |
| success                    | oklch(0.52 0.12 150)   | #287c42 | 40, 124, 66   |
| success-foreground         | oklch(0.985 0.004 295) | #fafafd | 250, 250, 253 |
| warning                    | oklch(0.63 0.12 85)    | #aa821e | 170, 130, 30  |
| progress                   | oklch(0.58 0.14 45)    | #bc5a29 | 188, 90, 41   |
| warning-foreground         | oklch(0.24 0.03 85)    | #261e0e | 38, 30, 14    |
| border                     | oklch(0.905 0.012 295) | #e0dee7 | 224, 222, 231 |
| input                      | oklch(0.905 0.012 295) | #e0dee7 | 224, 222, 231 |
| ring                       | oklch(0.52 0.16 295)   | #7250ba | 114, 80, 186  |
| sidebar                    | oklch(0.967 0.008 295) | #f4f3f9 | 244, 243, 249 |
| sidebar-foreground         | oklch(0.235 0.02 295)  | #1f1c27 | 31, 28, 39    |
| sidebar-primary            | oklch(0.52 0.16 295)   | #7250ba | 114, 80, 186  |
| sidebar-primary-foreground | oklch(0.985 0.004 295) | #fafafd | 250, 250, 253 |
| sidebar-accent             | oklch(0.945 0.02 295)  | #edeaf9 | 237, 234, 249 |
| sidebar-accent-foreground  | oklch(0.28 0.04 295)   | #2a253b | 42, 37, 59    |
| sidebar-border             | oklch(0.905 0.012 295) | #e0dee7 | 224, 222, 231 |
| sidebar-ring               | oklch(0.52 0.16 295)   | #7250ba | 114, 80, 186  |
| chart-1                    | oklch(0.55 0.16 40)    | #bb4717 | 187, 71, 23   |
| chart-2                    | oklch(0.55 0.16 255)   | #2171cc | 33, 113, 204  |
| chart-3                    | oklch(0.6 0.14 150)    | #319751 | 49, 151, 81   |
| chart-4                    | oklch(0.62 0.14 85)    | #ac7d00 | 172, 125, 0   |
| chart-5                    | oklch(0.55 0.02 260)   | #6b727e | 107, 114, 126 |
| panel-border-color         | oklch(0.905 0.012 295) | #e0dee7 | 224, 222, 231 |
| sidebar-rule-color         | oklch(0.905 0.012 295) | #e0dee7 | 224, 222, 231 |
| focus-ring                 | oklch(0.52 0.16 295)   | #7250ba | 114, 80, 186  |
| focus-keyline              | oklch(0.982 0.006 295) | #f9f8fd | 249, 248, 253 |

## Violet dark

- Ring · #e8e7ed → #dedde3 → #ac8ff8 → #9997a1
- Sphere · #2e2c37 → #ac8ff8 → #9997a1 → #dedde3 → #e8e7ed
- Sweep · #9997a1 → #ac8ff8 → #ac8ff8 → #ac8ff8 → #e8e7ed
- Arc · #9997a1 → #ac8ff8
- Satellite · #9997a1 → #ac8ff8 → #e8e7ed

| Role                       | OKLCH                  | HEX     | RGB           |
| -------------------------- | ---------------------- | ------- | ------------- |
| background                 | oklch(0.165 0.01 295)  | #0f0e12 | 15, 14, 18    |
| foreground                 | oklch(0.93 0.008 295)  | #e8e7ed | 232, 231, 237 |
| card                       | oklch(0.2 0.012 295)   | #16151b | 22, 21, 27    |
| card-foreground            | oklch(0.93 0.008 295)  | #e8e7ed | 232, 231, 237 |
| popover                    | oklch(0.21 0.012 295)  | #19171d | 25, 23, 29    |
| popover-foreground         | oklch(0.93 0.008 295)  | #e8e7ed | 232, 231, 237 |
| primary                    | oklch(0.72 0.15 295)   | #ac8ff8 | 172, 143, 248 |
| primary-foreground         | oklch(0.2 0.03 295)    | #171322 | 23, 19, 34    |
| secondary                  | oklch(0.27 0.014 295)  | #27252d | 39, 37, 45    |
| secondary-foreground       | oklch(0.9 0.008 295)   | #dedde3 | 222, 221, 227 |
| muted                      | oklch(0.25 0.012 295)  | #222127 | 34, 33, 39    |
| muted-foreground           | oklch(0.68 0.015 295)  | #9997a1 | 153, 151, 161 |
| accent                     | oklch(0.3 0.02 295)    | #2e2c37 | 46, 44, 55    |
| accent-foreground          | oklch(0.93 0.008 295)  | #e8e7ed | 232, 231, 237 |
| destructive                | oklch(0.55 0.19 27)    | #c9302d | 201, 48, 45   |
| destructive-foreground     | oklch(0.985 0.004 295) | #fafafd | 250, 250, 253 |
| success                    | oklch(0.7 0.13 150)    | #5cb572 | 92, 181, 114  |
| success-foreground         | oklch(0.2 0.03 150)    | #0c1a0f | 12, 26, 15    |
| warning                    | oklch(0.78 0.13 85)    | #ddb049 | 221, 176, 73  |
| progress                   | oklch(0.72 0.14 45)    | #eb8656 | 235, 134, 86  |
| warning-foreground         | oklch(0.24 0.03 85)    | #261e0e | 38, 30, 14    |
| border                     | oklch(0.31 0.012 295)  | #312f36 | 49, 47, 54    |
| input                      | oklch(0.31 0.012 295)  | #312f36 | 49, 47, 54    |
| ring                       | oklch(0.72 0.15 295)   | #ac8ff8 | 172, 143, 248 |
| sidebar                    | oklch(0.185 0.012 295) | #131218 | 19, 18, 24    |
| sidebar-foreground         | oklch(0.93 0.008 295)  | #e8e7ed | 232, 231, 237 |
| sidebar-primary            | oklch(0.72 0.15 295)   | #ac8ff8 | 172, 143, 248 |
| sidebar-primary-foreground | oklch(0.2 0.03 295)    | #171322 | 23, 19, 34    |
| sidebar-accent             | oklch(0.3 0.02 295)    | #2e2c37 | 46, 44, 55    |
| sidebar-accent-foreground  | oklch(0.93 0.008 295)  | #e8e7ed | 232, 231, 237 |
| sidebar-border             | oklch(0.31 0.012 295)  | #312f36 | 49, 47, 54    |
| sidebar-ring               | oklch(0.72 0.15 295)   | #ac8ff8 | 172, 143, 248 |
| chart-1                    | oklch(0.7 0.15 40)     | #eb7a52 | 235, 122, 82  |
| chart-2                    | oklch(0.7 0.15 255)    | #59a0f9 | 89, 160, 249  |
| chart-3                    | oklch(0.72 0.14 150)   | #5bbd74 | 91, 189, 116  |
| chart-4                    | oklch(0.78 0.14 85)    | #e0af3b | 224, 175, 59  |
| chart-5                    | oklch(0.72 0.02 260)   | #9da5b1 | 157, 165, 177 |
| panel-border-color         | oklch(0.31 0.012 295)  | #312f36 | 49, 47, 54    |
| sidebar-rule-color         | oklch(0.31 0.012 295)  | #312f36 | 49, 47, 54    |
| focus-ring                 | oklch(0.72 0.15 295)   | #ac8ff8 | 172, 143, 248 |
| focus-keyline              | oklch(0.165 0.01 295)  | #0f0e12 | 15, 14, 18    |

## Rose light

- Ring · #271a1c → #3f2529 → #b13554 → #685557
- Sphere · #fae8ea → #b13554 → #685557 → #3f2529 → #271a1c
- Sweep · #685557 → #b13554 → #b13554 → #b13554 → #3a2024
- Arc · #685557 → #b13554
- Satellite · #685557 → #b13554 → #3a2024

| Role                       | OKLCH                 | HEX     | RGB           |
| -------------------------- | --------------------- | ------- | ------------- |
| background                 | oklch(0.982 0.006 10) | #fdf7f8 | 253, 247, 248 |
| foreground                 | oklch(0.235 0.02 10)  | #271a1c | 39, 26, 28    |
| card                       | oklch(0.997 0.002 10) | #fffdfe | 255, 253, 254 |
| card-foreground            | oklch(0.235 0.02 10)  | #271a1c | 39, 26, 28    |
| popover                    | oklch(0.997 0.002 10) | #fffdfe | 255, 253, 254 |
| popover-foreground         | oklch(0.235 0.02 10)  | #271a1c | 39, 26, 28    |
| primary                    | oklch(0.52 0.16 10)   | #b13554 | 177, 53, 84   |
| primary-foreground         | oklch(0.985 0.004 10) | #fdf9f9 | 253, 249, 249 |
| secondary                  | oklch(0.955 0.014 10) | #f9ecee | 249, 236, 238 |
| secondary-foreground       | oklch(0.3 0.04 10)    | #3f2529 | 63, 37, 41    |
| muted                      | oklch(0.955 0.01 10)  | #f7edee | 247, 237, 238 |
| muted-foreground           | oklch(0.47 0.025 10)  | #685557 | 104, 85, 87   |
| accent                     | oklch(0.945 0.02 10)  | #fae8ea | 250, 232, 234 |
| accent-foreground          | oklch(0.28 0.04 10)   | #3a2024 | 58, 32, 36    |
| destructive                | oklch(0.5 0.2 27)     | #bb0916 | 187, 9, 22    |
| destructive-foreground     | oklch(0.985 0.004 10) | #fdf9f9 | 253, 249, 249 |
| success                    | oklch(0.52 0.12 150)  | #287c42 | 40, 124, 66   |
| success-foreground         | oklch(0.985 0.004 10) | #fdf9f9 | 253, 249, 249 |
| warning                    | oklch(0.63 0.12 85)   | #aa821e | 170, 130, 30  |
| progress                   | oklch(0.58 0.14 45)   | #bc5a29 | 188, 90, 41   |
| warning-foreground         | oklch(0.24 0.03 85)   | #261e0e | 38, 30, 14    |
| border                     | oklch(0.905 0.012 10) | #e7ddde | 231, 221, 222 |
| input                      | oklch(0.905 0.012 10) | #e7ddde | 231, 221, 222 |
| ring                       | oklch(0.52 0.16 10)   | #b13554 | 177, 53, 84   |
| sidebar                    | oklch(0.967 0.008 10) | #f9f2f3 | 249, 242, 243 |
| sidebar-foreground         | oklch(0.235 0.02 10)  | #271a1c | 39, 26, 28    |
| sidebar-primary            | oklch(0.52 0.16 10)   | #b13554 | 177, 53, 84   |
| sidebar-primary-foreground | oklch(0.985 0.004 10) | #fdf9f9 | 253, 249, 249 |
| sidebar-accent             | oklch(0.945 0.02 10)  | #fae8ea | 250, 232, 234 |
| sidebar-accent-foreground  | oklch(0.28 0.04 10)   | #3a2024 | 58, 32, 36    |
| sidebar-border             | oklch(0.905 0.012 10) | #e7ddde | 231, 221, 222 |
| sidebar-ring               | oklch(0.52 0.16 10)   | #b13554 | 177, 53, 84   |
| chart-1                    | oklch(0.55 0.16 40)   | #bb4717 | 187, 71, 23   |
| chart-2                    | oklch(0.55 0.16 255)  | #2171cc | 33, 113, 204  |
| chart-3                    | oklch(0.6 0.14 150)   | #319751 | 49, 151, 81   |
| chart-4                    | oklch(0.62 0.14 85)   | #ac7d00 | 172, 125, 0   |
| chart-5                    | oklch(0.55 0.02 260)  | #6b727e | 107, 114, 126 |
| panel-border-color         | oklch(0.905 0.012 10) | #e7ddde | 231, 221, 222 |
| sidebar-rule-color         | oklch(0.905 0.012 10) | #e7ddde | 231, 221, 222 |
| focus-ring                 | oklch(0.52 0.16 10)   | #b13554 | 177, 53, 84   |
| focus-keyline              | oklch(0.982 0.006 10) | #fdf7f8 | 253, 247, 248 |

## Rose dark

- Ring · #ede6e6 → #e3dcdd → #f2798f → #a19596
- Sphere · #372a2b → #f2798f → #a19596 → #e3dcdd → #ede6e6
- Sweep · #a19596 → #f2798f → #f2798f → #f2798f → #ede6e6
- Arc · #a19596 → #f2798f
- Satellite · #a19596 → #f2798f → #ede6e6

| Role                       | OKLCH                 | HEX     | RGB           |
| -------------------------- | --------------------- | ------- | ------------- |
| background                 | oklch(0.165 0.01 10)  | #120d0d | 18, 13, 13    |
| foreground                 | oklch(0.93 0.008 10)  | #ede6e6 | 237, 230, 230 |
| card                       | oklch(0.2 0.012 10)   | #1b1415 | 27, 20, 21    |
| card-foreground            | oklch(0.93 0.008 10)  | #ede6e6 | 237, 230, 230 |
| popover                    | oklch(0.21 0.012 10)  | #1d1617 | 29, 22, 23    |
| popover-foreground         | oklch(0.93 0.008 10)  | #ede6e6 | 237, 230, 230 |
| primary                    | oklch(0.72 0.15 10)   | #f2798f | 242, 121, 143 |
| primary-foreground         | oklch(0.2 0.03 10)    | #221013 | 34, 16, 19    |
| secondary                  | oklch(0.27 0.014 10)  | #2d2425 | 45, 36, 37    |
| secondary-foreground       | oklch(0.9 0.008 10)   | #e3dcdd | 227, 220, 221 |
| muted                      | oklch(0.25 0.012 10)  | #271f20 | 39, 31, 32    |
| muted-foreground           | oklch(0.68 0.015 10)  | #a19596 | 161, 149, 150 |
| accent                     | oklch(0.3 0.02 10)    | #372a2b | 55, 42, 43    |
| accent-foreground          | oklch(0.93 0.008 10)  | #ede6e6 | 237, 230, 230 |
| destructive                | oklch(0.55 0.19 27)   | #c9302d | 201, 48, 45   |
| destructive-foreground     | oklch(0.985 0.004 10) | #fdf9f9 | 253, 249, 249 |
| success                    | oklch(0.7 0.13 150)   | #5cb572 | 92, 181, 114  |
| success-foreground         | oklch(0.2 0.03 150)   | #0c1a0f | 12, 26, 15    |
| warning                    | oklch(0.78 0.13 85)   | #ddb049 | 221, 176, 73  |
| progress                   | oklch(0.72 0.14 45)   | #eb8656 | 235, 134, 86  |
| warning-foreground         | oklch(0.24 0.03 85)   | #261e0e | 38, 30, 14    |
| border                     | oklch(0.31 0.012 10)  | #362e2f | 54, 46, 47    |
| input                      | oklch(0.31 0.012 10)  | #362e2f | 54, 46, 47    |
| ring                       | oklch(0.72 0.15 10)   | #f2798f | 242, 121, 143 |
| sidebar                    | oklch(0.185 0.012 10) | #181111 | 24, 17, 17    |
| sidebar-foreground         | oklch(0.93 0.008 10)  | #ede6e6 | 237, 230, 230 |
| sidebar-primary            | oklch(0.72 0.15 10)   | #f2798f | 242, 121, 143 |
| sidebar-primary-foreground | oklch(0.2 0.03 10)    | #221013 | 34, 16, 19    |
| sidebar-accent             | oklch(0.3 0.02 10)    | #372a2b | 55, 42, 43    |
| sidebar-accent-foreground  | oklch(0.93 0.008 10)  | #ede6e6 | 237, 230, 230 |
| sidebar-border             | oklch(0.31 0.012 10)  | #362e2f | 54, 46, 47    |
| sidebar-ring               | oklch(0.72 0.15 10)   | #f2798f | 242, 121, 143 |
| chart-1                    | oklch(0.7 0.15 40)    | #eb7a52 | 235, 122, 82  |
| chart-2                    | oklch(0.7 0.15 255)   | #59a0f9 | 89, 160, 249  |
| chart-3                    | oklch(0.72 0.14 150)  | #5bbd74 | 91, 189, 116  |
| chart-4                    | oklch(0.78 0.14 85)   | #e0af3b | 224, 175, 59  |
| chart-5                    | oklch(0.72 0.02 260)  | #9da5b1 | 157, 165, 177 |
| panel-border-color         | oklch(0.31 0.012 10)  | #362e2f | 54, 46, 47    |
| sidebar-rule-color         | oklch(0.31 0.012 10)  | #362e2f | 54, 46, 47    |
| focus-ring                 | oklch(0.72 0.15 10)   | #f2798f | 242, 121, 143 |
| focus-keyline              | oklch(0.165 0.01 10)  | #120d0d | 18, 13, 13    |
