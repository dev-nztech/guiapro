import { test } from "node:test";
import assert from "node:assert/strict";
import { acessoInstalacao } from "./instalacao";

test("instalação: só admin com configurações e com um único escritório", () => {
  assert.equal(acessoInstalacao({ papel: "admin", configuracoes: true }, 1), "ok");
  assert.equal(acessoInstalacao({ papel: "colaborador", configuracoes: true }, 1), "sem_permissao"); // sócio
  assert.equal(acessoInstalacao({ papel: "admin", configuracoes: false }, 1), "sem_permissao");
  assert.equal(acessoInstalacao({ papel: "admin", configuracoes: true }, 2), "varios_escritorios");
  assert.equal(acessoInstalacao({ papel: "admin", configuracoes: true }, 0), "varios_escritorios");
});
