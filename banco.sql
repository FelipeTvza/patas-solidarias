PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS animais (
    id INTEGER PRIMARY KEY,
    nome TEXT NOT NULL,
    especie TEXT NOT NULL CHECK (especie IN ('Cachorro', 'Gato', 'Outro')),
    idade INTEGER NOT NULL CHECK (idade >= 0), -- idade aproximada em meses
    sexo TEXT NOT NULL,
    localizacao TEXT NOT NULL,
    descricao TEXT NOT NULL,
    foto TEXT NOT NULL,
    data_criacao TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS interesses (
    id INTEGER PRIMARY KEY,
    animal_id INTEGER NOT NULL REFERENCES animais(id),
    nome TEXT NOT NULL,
    email TEXT NOT NULL COLLATE NOCASE,
    data_criacao TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (animal_id, email)
);
