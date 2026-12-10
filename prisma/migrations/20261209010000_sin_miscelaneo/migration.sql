-- "Miscelaneo" se separó en Educación, Viajes, Regalos y Donaciones.
-- Lo cargado con esa categoría queda "Sin Categorizar" para reasignarlo a mano.
UPDATE "Movimiento" SET "categoria" = 'Sin Categorizar' WHERE "categoria" = 'Miscelaneo';
DELETE FROM "Presupuesto" WHERE "categoria" = 'Miscelaneo';
