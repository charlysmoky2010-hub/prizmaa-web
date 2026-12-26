# PHOTON GENESIS v0.2-dev (bulut kopyası)

SSD4TB üzerindeki orijinal `PHOTON_GENESIS_LAB` arşivine dokunulmadan, yalnızca
Python standart kütüphanesiyle geliştirilen klasik optik ve bilişsel simülasyon
paketi. Tüm deneyler sentetik veri, sabit tohum ve tekrarlanabilir çıktı kullanır.

## Kapsam ve sınırlar

- Model klasik koherent dalga optiğidir: tek frekans, iki mod, kayıpsız pasif öğeler.
- P-BIT bir kübit değildir; ışığın klasik alan büyüklüklerini nicemleyen dijital kayıttır.
- MNEMOS, CHRONOS, AUTOS, GENESIS klasik yazılım modelleridir.
- Fiziksel donanım, kuantum avantajı, bilinç, yapay zekâ genelliği veya kütle boşluğu iddiası yoktur.
- `photon_core.py`, v0.1 laboratuvar çekirdeğinin 26.12.2026 tarihli bulut anlık görüntüsüdür; orijinal kaynak değiştirilmedi.
- PTN MAAT v0.2 araştırmasının kendisi SSD4TB'de korunur. Buradaki `maat.py`, PTN MAAT'ın ileride alabileceği yapısal kanıt zarfıdır (`PTN_MAAT_EVIDENCE_V1`), orijinal v0.2 kodunun kopyası değildir.

## Modüller

| Dosya | Görev |
| --- | --- |
| `photon_core.py` | v0.1 anlık görüntü: `field`, `coupler`, `detect`, `step` |
| `pbit.py` | P-BIT kaydı: dalga boyu, genlik, faz, polarizasyon, süre, koherens, belirsizlik; 2-16 bit nicemleme |
| `lux.py` | Faz kaydırıcı, ışın ayırıcı, Mach-Zehnder, güç korunumu, dengeli algılama |
| `mnemos.py` | Kompleks doğrusal çağrışımlı bellek (W = Σ p p†), gürültülü geri çağırma, en yakın komşu kontrolü, soğuma |
| `chronos.py` | Nedensel bağlantılı, SHA-256 zincirli olay kaydı, doğrulama, tekrarlı oynatma |
| `autos.py` | Sınırlı öz model: artık, belirsizlik, sınır ihlali işaretleri, sağlık özeti |
| `genesis.py` | Mach-Zehnder faz öğrenimi (koordinat desen araması), rastgele arama kontrolü |
| `maat.py` | Kanıt kaydı denetimi, SHA-256 manifest, güvenli geri alma için paket denetimi |

## Çalıştırma

```bash
cd photon_genesis
python3 experiments/run_experiments.py     # deneyleri çalıştırır, evidence/ yazar
python3 -m unittest discover -s tests -v   # tüm testler
```

Deney çıktıları deterministiktir: aynı kaynak ve tohumlarla `evidence/` içindeki
dosyalar bayt bayt aynı üretilir.

## Kanıt dosyaları (`evidence/`)

- `experiment_results.json`: 6 deney kaydı, `PTN_MAAT_EVIDENCE_V1` şeması, kaynak SHA-256 özetleri.
- `experiment_manifest.json`: sonuç dosyasının SHA-256 manifesti (`PTN_MAAT_MANIFEST_V1`).
- `maat_audit.json`: kayıt ve manifest denetim raporu (`PTN_MAAT_AUDIT_V1`).

## PTN MAAT uyumluluk sözleşmesi

Her kanıt kaydı şu alanları taşır: `schema`, `id`, `claim`, `status`, `method`,
`data_scope`, `seeds`, `metrics`, `limitations`.

- `schema` = `PTN_MAAT_EVIDENCE_V1`
- `status` ∈ {`verified_here`, `not_verified`, `rejected`}
- `data_scope` ∈ {`synthetic`, `public_read_only`, `local_test`}
- `seeds`: boş olmayan, tamsayı değerli sözlük
- `metrics`: sonlu sayısal değerler içeren sözlük (NaN/Inf yasak)
- `limitations`: boş olmayan açıklama listesi
- `verified_here` kayıtlarında desteklenmeyen güçlü iddia terimleri reddedilir.

`evidence/` dosyaları yalnızca deneylerle birlikte yeniden üretilmelidir; kaynak
dosyalar değişince `test_compat_maat.py` eski kanıtı yakalar.

## Ölçülen sonuçlar (26.12.2026, tohum 20261226)

| Deney | Sonuç | Klasik kontrol |
| --- | --- | --- |
| LUX güç korunumu ve girişim | 64 rastgele iki-mod denemesinde bağıl güç kayması 0; 256 faz noktalı dengeli Mach-Zehnder görünürlüğü 1,0; karanlık port gücü 0 | v0.1 `coupler` kayması 0; v0.1 `step` 10 adımda 0,7141 |
| P-BIT nicemleme | 4/6/8/12 bit, 200'er sentetik durum: JSON turu ve nicemleme sınırı ihlali 0 | Analitik en-kötü-durum sınırları (`quantization_bounds`) |
| MNEMOS / en yakın komşu | 32 boyut, 12 desen, 200 deneme: gürültü 0,6/1,0/1,5/2,0 için MNEMOS 1,000/1,000/0,965/0,875; en yakın komşu 1,000/1,000/1,000/0,915 | En yakın komşu ortalamada 0,01875 önde; MNEMOS belirgin çapraz karışma gösterir |
| GENESIS faz öğrenimi | 6 tohum, 240 değerlendirme bütçesi: 6/6 hedefe ulaştı; ortalama öğrenilen sadakat 0,99996 (en düşük 0,99993) | Rastgele arama aynı bütçeyle ortalama 0,97783 (en iyi 0,99830) |
| AUTOS öz modeli | 100 sağlıklı + 100 sapmalı örnek: yanlış alarm 0; +0,05 sapmada tespit 100/100; sınır içi kalibrasyon hatası 0,00021 | Sabit eşik (0,005) aynı örneklerde 0 yanlış alarm, 100/100 tespit |
| CHRONOS olay kaydı | 32 olay: zincir doğrulandı; 2/2 kurcalama yakalandı; oynatma deterministik, güç 1,0 → 0,905 | Düz SHA-256 sağlama toplamı da 2/2 kurcalamayı yakaladı; zincir nedensel bağlantı ve sıra denetimi ekler |

Yorum: Bu sonuçlar klasik, sentetik simülasyonlardır. MNEMOS en yakın komşuya
göre hafif geridedir; AUTOS ve CHRONOS kontrolleri bu basit akışlarda aynı
tespit oranını verir. Kanıt, iddia edilen bir üstünlüğü değil, ölçülen
davranışı ve sınırları kaydeder. CHRONOS hash zinciri anahtarsız olduğu için
yalnızca bütünlük kanıtıdır; tüm zinciri yeniden hesaplayan bir saldırgana karşı
doğrulama sağlamaz.

## İlişkili çalışmalar ve kapsam notları

- **Yang–Mills (SSD4TB):** 2D SU(2) 20/20 ve 4D SU(2) 30/30 sonuçları bu bulut oturumundan okunamadı. Bu paket Yang–Mills verisi içermez ve fiziksel olarak gerekçelendirilmemiş bir ilişkisel eşleme kurmaz. Gelecekte ilişkisel yapı keşfi yalnızca açıkça belgelenmiş bir veri köprüsü ve MAAT denetimiyle ayrı bir dalda ele alınmalıdır.
- **SKYROS:** Kaynakları SSD4TB'de; buluttan erişilemediği için SKYROS görev/koordinasyon entegrasyonu yapılmadı ve yeni bir SKYROS oluşturulmadı. Bu paket sentetik araştırma verisi kullanır ve hiçbir PRIZMAA kullanıcı verisini okumaz.
- **PTN MAAT v0.2:** Orijinal araştırma SSD4TB'de korunur. Buradaki `maat.py` yalnızca yapısal kanıt/denetim zarfıdır; v0.2 kodunun yerine geçmez ve canlı sisteme bağlanmadı.
- **PRIZMAA PR #12:** Bulut erişim kök nedeni ayrı dalda ele alınır (`fix/prizmaa-cloud-diagnosis-20261226`); bu paket ürün ağacına bağlanmadı.
