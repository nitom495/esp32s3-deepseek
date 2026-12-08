import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { createFormulaServer } from './server.mjs';

const cases = [
  String.raw`\frac{1}{\sqrt{1+\frac{x^2}{y}}}`,
  String.raw`\Phi(x)=\begin{cases}-\dfrac{1}{2\pi}\ln|x|,&n=2,\\[6pt]
  \dfrac{|x|^{2-n}}{(n-2)\omega_n},&n\ge3.\end{cases}`,
  String.raw`\left\langle\frac{a}{b}\middle|c\right\rangle
    \xRightarrow[n\to\infty]{\text{收敛}} \Bigl\lfloor x\Bigr\rfloor`,
  String.raw`\Phi''''+m^2\Phi=0,\qquad
    \Phi(\varphi)=\{e^{\pm im\varphi}\}\quad(m\in\mathbb Z\text{ 为保证单值性})`,
  String.raw`\nabla\cdot\mathbf{D}=\rho_f,\quad
    \nabla\times\mathbf{H}=\mathbf{J}_f+\frac{\partial\mathbf{D}}{\partial t}`,
  String.raw`\nabla^2 u=\frac{1}{r^2}\frac{\partial}{\partial r}
    \left(r^2\frac{\partial u}{\partial r}\right)
    +\frac{1}{r^2\sin\theta}\frac{\partial}{\partial\theta}
    \left(\sin\theta\frac{\partial u}{\partial\theta}\right)
    +\frac{1}{r^2\sin^2\theta}\frac{\partial^2u}{\partial\varphi^2}=0`,
];

test('serve bounded device bitmaps for streamed chat formulas', async (t) => {
  const server = createFormulaServer().listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const url = 'http://127.0.0.1:' + server.address().port;
  assert.equal((await fetch(url + '/health')).status, 200);
  const post = (body) => fetch(url + '/render', { method: 'POST', body });
  for (const formula of cases) {
    const response = await post(formula);
    assert.equal(response.status, 200, formula);
    const data = Buffer.from(await response.arrayBuffer());
    const width = data.readUInt16LE(4);
    const height = data.readUInt16LE(6);
    assert.equal(data.subarray(0, 4).toString(), 'FM01');
    assert(width > 0 && width <= 148 && height > 0 && height <= 206);
    assert.equal(data.length, 8 + Math.ceil(width / 8) * height);
    assert(data.subarray(8).some((b) => b !== 0), formula);
  }
  assert.equal((await post('')).status, 400);
  assert.equal((await post(String.raw`\notARealMacro{x}`)).status, 422);
  assert.equal((await post('x'.repeat(3073))).status, 413);
});
