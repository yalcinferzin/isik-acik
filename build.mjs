// Derleme: src/ + gorseller/  ->  dist/worker.js (yayınlanan dosya) ve dist/isik-acik-avatarlar.txt (siteye bir kez yüklenen avatar paketi)
import { build, transform } from 'esbuild';
import fs from 'fs';
import crypto from 'crypto';

const oku = f => fs.readFileSync('src/' + f, 'utf8');
const kucult = async (kod, ayar = {}) => (await transform(kod, { minify: true, charset: 'utf8', target: 'es2022', ...ayar })).code;
fs.mkdirSync('dist', { recursive: true });

// Avatar görselleri depoda yok. Görsel bulunamazsa yerine boş (saydam) bir resim konur, uygulama yine derlenir.
const BOS = 'UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==';
const gorsel = f => { const yol = 'gorseller/avatarlar/' + f; return fs.existsSync(yol) ? fs.readFileSync(yol).toString('base64') : BOS; };

// 1) Avatar paketi: ölçüler + görseller + çizim kodu tek dosyada
const ST = oku('avatarlar.json').trim().replace(/"@([\w-]+\.webp)"/g, (_, f) => `"data:image/webp;base64,${gorsel(f)}"`);
const paket = Buffer.from(await kucult(`(()=>{const ST=${ST};${oku('avatar.js')};window.AVK=Object.assign(AV,{ST});})();`));
const ozet = crypto.createHash('sha256').update(paket).digest('hex');
fs.writeFileSync('dist/isik-acik-avatarlar.txt', paket);

// 2) Sayfa: CSS ve JS, HTML'in içine gömülür
const js = (await kucult(oku('app.js'))).replace(/<\/script/g, '<\\/script');
const css = (await transform(oku('style.css'), { loader: 'css', minify: true })).code;
fs.writeFileSync('dist/index.gen.html', oku('index.html').replace('/*CSS*/', () => css.trim()).replace('/*AVH*/', ozet.slice(0, 8)).replace('/*JS*/', () => js.trim()));
fs.writeFileSync('dist/icon.b64.txt', fs.readFileSync('gorseller/icon.png').toString('base64'));

// 3) Worker: sayfa, servis çalışanı ve simge içine alınır. Avatar paketinin yalnızca özeti ve boyu gömülür.
await build({
  entryPoints: ['src/worker.js'], bundle: true, minify: true, charset: 'utf8', format: 'esm', target: 'es2022',
  external: ['cloudflare:workers'], loader: { '.html': 'text', '.txt': 'text' },
  define: { AVH: JSON.stringify(ozet), AVN: String(paket.length) }, outfile: 'dist/worker.js',
});
console.log('dist/worker.js', fs.statSync('dist/worker.js').size, 'bayt');
console.log('avatar paketi', paket.length, 'bayt, özet', ozet);
