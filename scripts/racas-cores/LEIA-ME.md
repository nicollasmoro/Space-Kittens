# Cores dos rostos desenhados (1.121)

As cores novas das raças de rosto desenhado são pintadas pelo jogo. Estes scripts fazem as **máscaras do pelo**
(`www/kits/racas/mascara/<rosto>-<quadro>.png`), que dizem onde pintar, e medem a claridade do pelo de cada rosto
(a tabela `FUR_Q` em `www/index.html`).

Só precisa rodar de novo se uma cabeça desenhada mudar ou entrar um rosto novo:

```
python3 -m pip install numpy scipy pillow
python3 scripts/racas-cores/gen_masks.py www/kits/racas/mascara
```

O script imprime os números de cada rosto: copie para `FUR_Q` no `index.html`.

- `fur.py`: regras de cor do pelo de cada rosto e os olhos (os do Maine Coon e do Caracal estão marcados à mão em `EYE_FIX`).
- `recolor.py`: as cores (mesmos degradês de `FUR_PAL` no jogo) e a prévia.
- `previa.py saida.png`: monta a folha com todos os rostos e cores.
