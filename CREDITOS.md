# Créditos y licencias de Carrete

Carrete es una adaptación no oficial de M-Film 0.3.0, de HNGSeries, para el navegador del iPhone.
https://github.com/HNGSeries/mfilm-canon-film-simulation

- **Código** (`app.js`, `motor.js`, `sw.js`, `index.html`, `estilo.css`): GPL-2.0, ver `LICENSE.txt`. El motor
  reescribe en WebGL los pasos de revelado de M-Film (diciembre de 2026). Si compartes la app, comparte también este código.
- **Foto de muestra** (`muestra.jpg`): de M-Film, reducida.
- **Tablas de color** (`luts/`): las de M-Film 0.3.0, convertidas a PNG sin cambiar sus valores.
  - 53 películas: "Pat David", https://patdavid.net, CC BY-SA 4.0, modificadas por M-Film.
  - 20 películas (portra160, portra400, portra800, portra800p1, portra800p2, ektar100, gold200, ultramax400, kodachrome64,
    e100, vision50d, vision200t, vision250d, vision500t, verita200d, pro400h, c200, xtra400, velvia100, provia100f):
    Derived from spektrafilm by Andrea Volpato, https://github.com/andreavolpato/spektrafilm, licensed CC BY-SA 4.0.
    Modified by the M-Film project. Ver `SPEKTRAFILM_LICENSE.txt` y `SPEKTRAFILM_CHANGELOG.txt`.
  - Las 6 restantes son de M-Film.
  - Licencia: https://creativecommons.org/licenses/by-sa/4.0/
- **Archivo** (tipografía): SIL Open Font License 1.1, ver `fonts/OFL-Archivo.txt`.

Las simulaciones imitan el estilo de cada película; ninguna está medida contra la película real. Los nombres son marcas
de sus dueños y solo dicen qué película se imita. No hay relación con Kodak, Fujifilm, Ilford, Canon ni otras marcas.

## Film-Luts licence

Film-Luts' own notice. Its maintainer writes that he "does not claim ownership of the LUTs", so this covers his
export and packaging, and the terms above apply to the tables.

```
MIT License

Copyright (c) 2024 Yahia

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
