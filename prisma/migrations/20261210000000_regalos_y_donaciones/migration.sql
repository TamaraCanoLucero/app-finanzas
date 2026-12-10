-- "Regalos" y "Donaciones" se unificaron en "Regalos y donaciones".
UPDATE "Movimiento" SET "categoria" = 'Regalos y donaciones' WHERE "categoria" IN ('Regalos', 'Donaciones');
DELETE FROM "Presupuesto" WHERE "categoria" IN ('Regalos', 'Donaciones');
