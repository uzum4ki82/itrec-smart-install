import { describe, expect, it } from 'vitest';
import { parseMaterialsCsv, purchaseInMaterialUnit } from './catalog';

describe('importación CSV del catálogo', () => {
  it('lee punto y coma, comillas, euros con coma y nombres en español', () => {
    const r = parseMaterialsCsv(
      '﻿Código;Descripción;Categoría;Unidad;Precio compra;Precio venta;Desperdicio;Unidad venta\n' +
        'H07-25;"Cable H07V-K 2,5 mm²; rojo";Conductor;rollo;45,90;69,00;5;100\n' +
        'CAJA-MEC;Caja de mecanismo;caja;ud;0,35;0,80;;\n',
    );
    expect(r.errors).toEqual([]);
    expect(r.rows).toEqual([
      { line: 2, code: 'H07-25', description: 'Cable H07V-K 2,5 mm²; rojo', category: 'conductor', unit: 'rollo', purchasePriceCents: 4590, salePriceCents: 6900, wastePct: 5, commercialUnitQty: 100 },
      { line: 3, code: 'CAJA-MEC', description: 'Caja de mecanismo', category: 'box', unit: 'ud', purchasePriceCents: 35, salePriceCents: 80, wastePct: 0, commercialUnitQty: 1 },
    ]);
  });
  it('coma como separador y precios vacíos (sin inventar)', () => {
    const r = parseMaterialsCsv('codigo,descripcion,categoria,unidad\nT20,Tubo corrugado 20,tubo,m');
    expect(r.rows[0]).toMatchObject({ code: 'T20', category: 'tube', unit: 'm', purchasePriceCents: null, salePriceCents: null });
  });
  it('informa de cada línea errónea sin detener las demás', () => {
    const r = parseMaterialsCsv('codigo;descripcion;categoria;unidad;precio_venta\nA;;xx;m;1\nB;Bien;tubo;m;abc\nC;Vale;tubo;m;2\nC;Otra;tubo;m;3');
    expect(r.rows.map((x) => x.code)).toEqual(['C']);
    expect(r.errors.map((e) => e.line)).toEqual([2, 3, 5]);
    expect(r.errors[0]?.message).toContain('falta la descripción');
    expect(r.errors[2]?.message).toContain('repetido');
  });
  it('exige la cabecera mínima', () => {
    expect(parseMaterialsCsv('nombre;precio\nx;1').errors[0]?.message).toContain('Faltan columnas');
    expect(parseMaterialsCsv('  \n').errors[0]?.message).toContain('vacío');
  });
});

describe('cantidad de compra en la unidad del material', () => {
  it('rollos, barras y unidades', () => {
    expect(purchaseInMaterialUnit(2.6, { unit: 'rollo', waste_pct: 0, commercial_unit_qty: 100 })).toBe(1);
    expect(purchaseInMaterialUnit(190, { unit: 'rollo', waste_pct: 5, commercial_unit_qty: 100 })).toBe(2);
    expect(purchaseInMaterialUnit(6.4, { unit: 'm', waste_pct: 10, commercial_unit_qty: 2 })).toBe(8);
    expect(purchaseInMaterialUnit(2.2, { unit: 'm', waste_pct: 0, commercial_unit_qty: 1 })).toBe(3);
    expect(purchaseInMaterialUnit(3, { unit: 'ud', waste_pct: 0, commercial_unit_qty: 1 })).toBe(3);
  });
});
