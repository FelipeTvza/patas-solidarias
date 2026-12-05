import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const caminho = fileURLToPath(new URL('./dados/patas.sqlite3', import.meta.url));
const db = new DatabaseSync(caminho, { readOnly: true });
console.log('Animais cadastrados');
console.table(db.prepare('SELECT id, nome, especie, idade AS meses, localizacao FROM animais ORDER BY id').all());
console.log('Manifestações de interesse');
console.table(db.prepare(`SELECT animais.nome AS animal, interesses.nome AS interessado, interesses.data_criacao
  FROM interesses JOIN animais ON animais.id = interesses.animal_id ORDER BY interesses.id`).all());
db.close();
