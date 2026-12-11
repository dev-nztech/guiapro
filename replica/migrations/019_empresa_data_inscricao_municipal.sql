-- 019: data da inscrição municipal no cadastro da empresa (vem na planilha de importação)
USE prazos_entregas;

ALTER TABLE empresas
  ADD COLUMN data_inscricao_municipal DATE NULL AFTER inscricao_municipal;
