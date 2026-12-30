# einrichten.py – baut einmalig Bilder, Stoffe und Netze aus den Spieldaten. Wird von Spielen.bat aufgerufen
import os
import traceback
import unreal

WURZEL = '/Game/Kestrel'
DATEN = os.path.join(unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_content_dir()), 'Daten')
MARKE = os.path.join(unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_saved_dir()), 'eingerichtet.txt')
mel = unreal.MaterialEditingLibrary
werkzeug = unreal.AssetToolsHelpers.get_asset_tools()
fehler = []


def versuche(was, tu):
    try:
        return tu()
    except Exception:
        fehler.append(was)
        unreal.log_warning('Kestrel: {} ging nicht\n{}'.format(was, traceback.format_exc()))
        return None


# ---------- Bilder ----------

def bilder():
    auftraege = []
    for name in sorted(os.listdir(DATEN)):
        if not name.endswith('.png'):
            continue
        a = unreal.AssetImportTask()
        a.set_editor_property('filename', os.path.join(DATEN, name))
        a.set_editor_property('destination_path', WURZEL + '/Bilder')
        a.set_editor_property('destination_name', name[:-4])
        a.set_editor_property('automated', True)
        a.set_editor_property('replace_existing', True)
        a.set_editor_property('save', True)
        auftraege.append(a)
    werkzeug.import_asset_tasks(auftraege)
    unreal.log('Kestrel: {} Bilder'.format(len(auftraege)))


# ---------- Stoffe ----------

class Stoff:
    """Kleiner Helfer: legt ein Material an und verbindet Knoten in einer Zeile."""

    def __init__(self, name, **werte):
        self.name = name
        pfad = '{}/Stoffe/{}'.format(WURZEL, name)
        if unreal.EditorAssetLibrary.does_asset_exist(pfad):
            self.m = unreal.EditorAssetLibrary.load_asset(pfad)
            mel.delete_all_material_expressions(self.m)
        else:
            self.m = werkzeug.create_asset(name, WURZEL + '/Stoffe', unreal.Material, unreal.MaterialFactoryNew())
        for k, w in werte.items():
            self.m.set_editor_property(k, w)
        for k in ('used_with_instanced_static_meshes', 'used_with_nanite'):
            try:
                self.m.set_editor_property(k, True)
            except Exception:
                pass  # setzt der Editor sonst selbst
        self.y = 0

    def knoten(self, art, von=(), **werte):
        k = mel.create_material_expression(self.m, getattr(unreal, 'MaterialExpression' + art), -400, self.y)
        self.y += 160
        for n, w in werte.items():
            k.set_editor_property(n, w)
        for ein, quelle in dict(von).items():
            self.verbinde(quelle, k, ein)
        return k

    def verbinde(self, quelle, ziel, ein):
        aus = ''
        if isinstance(quelle, tuple):
            quelle, aus = quelle
        if not mel.connect_material_expressions(quelle, aus, ziel, ein):
            raise RuntimeError('{}: Eingang {} nicht verbunden'.format(self.name, ein))

    def zahl(self, name, wert):
        return self.knoten('ScalarParameter', parameter_name=name, default_value=wert)

    def farbe(self, name, r, g, b):
        return self.knoten('VectorParameter', parameter_name=name, default_value=unreal.LinearColor(r, g, b, 1))

    def instanz(self, nummer, sonst):
        # Der Wert je Instanz ist sicher nur im Eckenprogramm lesbar, der Interpolator reicht ihn weiter
        return self.knoten('VertexInterpolator', {'': self.knoten('PerInstanceCustomData', data_index=nummer, const_default_value=sonst)})

    def raum(self, weite):
        """Ort in der Welt, wiederholt sich alle `weite` Zentimeter. Frac macht aus der großen Koordinate eine gewöhnliche Zahl."""
        teil = self.knoten('Divide', {'A': self.knoten('WorldPosition')}, const_b=weite)
        return self.knoten('Frac', {'': teil})

    def code(self, text, ein, art='FLOAT3', mehr=()):
        typ = lambda a: getattr(unreal.CustomMaterialOutputType, 'CMOT_' + a)
        eingaenge = []
        for n in ein:
            c = unreal.CustomInput()
            c.set_editor_property('input_name', n)
            eingaenge.append(c)
        ausgaenge = []
        for n, a in mehr:
            c = unreal.CustomOutput()
            c.set_editor_property('output_name', n)
            c.set_editor_property('output_type', typ(a))
            ausgaenge.append(c)
        return self.knoten('Custom', ein, code=text, output_type=typ(art), inputs=eingaenge, additional_outputs=ausgaenge)

    def an(self, wohin, quelle):
        aus = ''
        if isinstance(quelle, tuple):
            quelle, aus = quelle
        if not mel.connect_material_property(quelle, aus, getattr(unreal.MaterialProperty, 'MP_' + wohin)):
            raise RuntimeError('{}: {} nicht verbunden'.format(self.name, wohin))

    def fertig(self):
        mel.recompile_material(self.m)
        unreal.EditorAssetLibrary.save_loaded_asset(self.m)
        unreal.log('Kestrel: Stoff {}'.format(self.name))


RAUSCHEN = '''
#define KH(q) frac(sin(dot((q), float3(127.1, 311.7, 74.7))) * 43758.5453)
float grob = 0.0;
for (int o = 0; o < 2; o++)
{
    float viele = o == 0 ? 6.0 : 40.0;
    float3 p = Raum * viele;
    float3 i = floor(p);
    float3 f = p - i;
    f = f * f * (3.0 - 2.0 * f);
    float3 j = fmod(i + 1.0, viele);
    float unten = lerp(lerp(KH(i), KH(float3(j.x, i.y, i.z)), f.x), lerp(KH(float3(i.x, j.y, i.z)), KH(float3(j.x, j.y, i.z)), f.x), f.y);
    float oben = lerp(lerp(KH(float3(i.x, i.y, j.z)), KH(float3(j.x, i.y, j.z)), f.x), lerp(KH(float3(i.x, j.y, j.z)), KH(j), f.x), f.y);
    grob += lerp(unten, oben, f.z) * (o == 0 ? 0.65 : 0.35);
}
'''


def stein(name, doppelt):
    s = Stoff(name, two_sided=doppelt)
    ein = {
        'Farbe': s.farbe('Farbe', 0.5, 0.5, 0.5), 'Ecke': s.knoten('VertexColor'), 'Raum': s.raum(1600.0), 'Rau': s.zahl('Rau', 0.8),
        'R': s.instanz(0, 1.0), 'G': s.instanz(1, 1.0), 'B': s.instanz(2, 1.0),
    }
    c = s.code(RAUSCHEN + 'RauAus = saturate(Rau + (grob - 0.5) * 0.18);\nreturn Farbe * pow(abs(Ecke), 2.2) * float3(R, G, B) * (0.82 + 0.36 * grob);', ein, mehr=[('RauAus', 'FLOAT1')])
    s.an('BASE_COLOR', c)
    s.an('ROUGHNESS', (c, 'RauAus'))
    s.an('METALLIC', s.zahl('Metall', 0.0))
    s.an('EMISSIVE_COLOR', s.farbe('Leuchten', 0, 0, 0))
    s.fertig()


FASSADE = '''
#define KH(q) frac(sin(dot((q), float2(127.1, 311.7))) * 43758.5453)
float art = Bau.x;
float saat = Bau.z * 91.0;
float weit = max(Tiefe, 1.0) * 0.01;
float quer = max(abs(Blick.z), 0.15);
float weich = weit * 0.0011 / quer + 0.004;
float nah = 1.0 - smoothstep(0.3, 1.0, weich);
Metall = 0.0; Licht = 0.0;
if (Seite.y > 0.5)
{
    // Flachdach mit hellem Rand
    float2 q = UV * Mass.xz;
    float2 e = min(q, Mass.xz - q);
    float rand = min(e.x, e.y);
    float3 teer = lerp(float3(0.085, 0.082, 0.09), float3(0.24, 0.225, 0.21), step(0.5, frac(Bau.z * 7.3)));
    teer *= 0.85 + 0.3 * KH(floor(q * 0.7) + saat);
    Rauheit = 0.92;
    return lerp(Farbe * 0.85 + 0.03, teer, smoothstep(0.4, 0.42 + weich, rand));
}
float breit = Seite.x > 0.5 ? Mass.z : Mass.x;
float hoch = max(Mass.y, 0.1);
float u = UV.x * breit;
float v = UV.y * hoch;
bool glas = art > 1.5 && art < 2.5;
bool holz = art > 2.5 && art < 3.5;
bool dach = art > 3.5;
float spalten = max(1.0, floor(breit / (glas ? 1.9 : holz ? 2.9 : 2.5 + frac(Bau.z * 5.1) * 0.7) + 0.5));
float reihen = max(1.0, floor(hoch / (holz ? 2.5 : 3.5) + 0.5));
float2 netz = float2(UV.x * spalten, UV.y * reihen);
float2 raum = float2(breit / spalten, hoch / reihen);
float2 zelle = floor(netz);
float2 q = (frac(netz) - 0.5) * raum;
float w1 = KH(zelle + saat + Seite.x * 17.0);
float w2 = KH(zelle * 1.7 + saat + 40.0 + Seite.x * 11.0);
bool laden = Bau.y > 0.5 && !holz && !dach && zelle.y < 0.5;
float2 halb = glas ? raum * 0.5 - float2(0.06, 0.0) : holz ? float2(0.55, 0.62) : float2(0.5 + 0.3 * frac(Bau.z * 3.7), 0.78 + 0.24 * frac(Bau.z * 9.1));
halb = max(min(halb, raum * 0.5 - 0.12), 0.01);
float2 bei = q;
if (glas) { halb.y = max(raum.y * 0.5 - 0.42, 0.01); bei.y -= 0.36; }
if (laden) { halb = float2(max(raum.x * 0.5 - 0.16, 0.01), 1.15); bei.y = q.y + raum.y * 0.5 - 1.55; }
float2 k1 = 1.0 - smoothstep(halb - weich, halb + weich, abs(bei));
float2 k2 = 1.0 - smoothstep(halb + 0.11 - weich, halb + 0.11 + weich, abs(bei));
float scheibe = dach ? 0.0 : k1.x * k1.y;
float rahmen = dach ? 0.0 : k2.x * k2.y - scheibe;
float anteil = dach ? 0.0 : saturate(4.0 * halb.x * halb.y / (raum.x * raum.y));

// Mauer: Schmutz, Ziegelreihen aus der Nähe
float3 mauer = Farbe * (0.9 + 0.2 * KH(floor(float2(u * 0.5, v * 0.12)) + saat));
if (Bau.y > 0.5) mauer *= 0.74 + 0.26 * smoothstep(0.0, 7.0, v);
if (art < 1.5 || holz)
{
    float2 stein = holz ? float2(9.0, 0.2) : art < 0.5 ? float2(0.42, 0.14) : float2(1.4, 0.7);
    float2 g = float2(u, v) / stein;
    g.x += 0.5 * fmod(floor(g.y), 2.0);
    float2 fuge = min(frac(g), 1.0 - frac(g)) * stein;
    float dicht = 1.0 - smoothstep(0.15, 0.6, weich / stein.y);
    mauer *= lerp(1.0, (0.86 + 0.28 * KH(floor(g) + saat)) * lerp(0.62, 1.0, smoothstep(0.004, 0.02 + weich, min(fuge.x, fuge.y))), dicht);
}
float3 leiste = glas ? float3(0.16, 0.18, 0.21) : holz ? float3(0.62, 0.6, 0.56) : mauer * 1.45 + 0.03;
float3 wand = glas ? lerp(mauer * 0.95, float3(0.05, 0.065, 0.085), 0.2) : mauer;
if (!glas && !laden && !dach)
{
    // Fensterbank mit Schatten, Sturz darüber
    float2 b1 = 1.0 - smoothstep(float2(halb.x + 0.22, 0.09) - weich, float2(halb.x + 0.22, 0.09) + weich, abs(bei + float2(0.0, halb.y + 0.2)));
    float2 b2 = 1.0 - smoothstep(float2(halb.x + 0.18, 0.1) - weich, float2(halb.x + 0.18, 0.1) + weich, abs(bei + float2(0.0, halb.y + 0.4)));
    wand = lerp(wand, leiste, b1.x * b1.y * nah);
    wand *= 1.0 - 0.45 * b2.x * b2.y * nah;
}

// Echte Tiefe: der Blick läuft durch die Öffnung bis in das Zimmer dahinter
float3 strahl = float3(-Blick.x, -Blick.y, max(Blick.z, 0.04));
float2 lauf = strahl.xy / strahl.z;
float2 sinn = step(0.0, lauf) * 2.0 - 1.0;
float tief = glas ? 0.16 : laden ? 0.45 : holz ? 0.17 : 0.34;
float2 luecke = abs(sinn * halb - bei) / (abs(lauf) + 0.0001);
float treffer = min(luecke.x, luecke.y);
float laibung = nah * step(treffer, tief) * scheibe;
float2 hinten = lerp(bei, clamp(bei + lauf * tief, -halb, halb), nah);
float3 stirn = leiste * (luecke.y < luecke.x ? (lauf.y > 0.0 ? 0.32 : 1.05) : 0.62);
float2 platz = max(raum * 0.5 - float2(0.12, 0.2), 0.05);
float2 weg = (sinn * platz - hinten) / (lauf + sinn * 0.0001);
float rueck = laden ? 6.0 : 3.2 + 2.0 * w1;
float ende = max(min(rueck, min(weg.x, weg.y)), 0.0);
float3 drin = float3(hinten + lauf * ende, ende / rueck);
float3 tapete = lerp(float3(0.62, 0.52, 0.4), 0.45 + 0.25 * cos(6.283 * (float3(0.0, 0.33, 0.67) + w2)), 0.35);
float3 zimmer = tapete;
if (ende < rueck) zimmer = weg.y < weg.x ? (lauf.y > 0.0 ? float3(0.8, 0.76, 0.7) : float3(0.26, 0.17, 0.11)) : tapete * 0.8;
else
{
    float ding = KH(float2(floor(drin.x / 0.9 + w1 * 9.0), saat));
    zimmer = lerp(zimmer, float3(0.2, 0.13, 0.08) + 0.12 * ding, step(drin.y, -platz.y + 0.6 + ding * 1.7) * step(0.35, ding));
}
float3 innen = zimmer * lerp(0.13, 0.05, drin.z) * (0.6 + 0.4 * w2);
if (glas) innen = lerp(innen, mauer * (0.25 + 0.3 * w2), 0.45);
float jalousie = step(w2, 0.42) * step(halb.y * (0.9 - 3.2 * w2), hinten.y) * (glas || laden ? 0.0 : 1.0);
innen = lerp(innen, float3(0.34, 0.31, 0.27), jalousie);
float stab = glas ? 0.0 : laden ? 1.0 - smoothstep(0.03, 0.03 + weich, abs(abs(hinten.x) - halb.x * 0.45)) : max(1.0 - smoothstep(0.03, 0.03 + weich, abs(hinten.x)), 1.0 - smoothstep(0.035, 0.035 + weich, abs(hinten.y - 0.05)));
innen = lerp(innen, leiste, stab * nah);
innen = lerp(innen, stirn, laibung);
float3 bild = lerp(lerp(wand, leiste, saturate(rahmen)), innen, scheibe);
float3 mittel = lerp(wand, glas ? mauer * 0.45 : float3(0.045, 0.055, 0.08), anteil);
bild = lerp(mittel, bild, nah);
float unter = hoch - v;
if (!dach && !holz)
{
    float gesims = 1.0 - smoothstep(glas ? 0.45 : 0.75, (glas ? 0.45 : 0.75) + weich, unter);
    bild = lerp(bild, leiste * 0.9, gesims);
    scheibe *= 1.0 - gesims;
    anteil *= 1.0 - gesims;
}
float glanz = lerp(anteil, scheibe * (1.0 - stab * nah) * (1.0 - laibung), nah) * (glas ? 1.0 : 0.75);
float schwelle = laden ? 0.3 : glas ? 0.87 : 0.72;
float an = lerp(anteil * (1.0 - schwelle) * 0.6, scheibe * (1.0 - stab * 0.9) * (1.0 - laibung) * step(schwelle, w1) * lerp(saturate(dot(zimmer, 0.45)), 0.62, jalousie), nah);
Rauheit = lerp(0.88, 0.09, glanz);
Metall = glanz * (glas ? 0.55 : 0.12);
Licht = an * lerp(float3(1.0, 0.58, 0.26), float3(1.0, 0.82, 0.6), w2) * 1.6;
return bild;
'''


def fassade():
    s = Stoff('M_Fassade')
    paar = lambda a, b: s.knoten('AppendVector', {'A': a, 'B': b})
    farbe = paar(paar(s.instanz(0, 1.0), s.instanz(1, 1.0)), s.instanz(2, 1.0))
    bau = paar(paar(s.instanz(3, 0.0), s.instanz(4, 0.0)), s.instanz(5, 0.5))
    mass = paar(paar(s.instanz(6, 10.0), s.instanz(7, 20.0)), s.instanz(8, 10.0))
    # Blick zur Kamera in Koordinaten der Wand: x waagerecht, y nach oben, z heraus
    blick = s.knoten('Transform', {'': s.knoten('CameraVectorWS')}, transform_source_type=unreal.MaterialVectorCoordTransformSource.TRANSFORMSOURCE_WORLD, transform_type=unreal.MaterialVectorCoordTransform.TRANSFORM_TANGENT)
    c = s.code(FASSADE, {
        'UV': s.knoten('TextureCoordinate'), 'Seite': s.knoten('VertexColor'), 'Farbe': farbe, 'Bau': bau, 'Mass': mass, 'Blick': blick, 'Tiefe': s.knoten('PixelDepth'),
    }, mehr=[('Rauheit', 'FLOAT1'), ('Metall', 'FLOAT1'), ('Licht', 'FLOAT3')])
    s.an('BASE_COLOR', c)
    s.an('ROUGHNESS', (c, 'Rauheit'))
    s.an('METALLIC', (c, 'Metall'))
    s.an('EMISSIVE_COLOR', (c, 'Licht'))
    s.fertig()


def etagen():
    # Große Einzelhäuser: Stockwerke und Pfosten aus dem Ort in der Welt
    s = Stoff('M_Etagen')
    ein = {'Farbe': s.farbe('Farbe', 0.3, 0.4, 0.5), 'Raum': s.raum(1200.0), 'N': s.knoten('VertexNormalWS'), 'Rau': s.zahl('Rau', 0.3), 'Metall': s.zahl('Metall', 0.3)}
    c = s.code('''
float3 p = Raum * 12.0;
float decke = step(fmod(p.z, 4.0), 0.7);
float laengs = abs(N.x) > abs(N.y) ? p.y : p.x;
float pfosten = step(fmod(laengs, 2.0), 0.16);
float wand = abs(N.z) > 0.7 ? 1.0 : max(decke, pfosten);
RauAus = lerp(0.08, max(Rau, 0.5), wand);
MetallAus = lerp(0.6, Metall, wand);
return lerp(Farbe * 0.35, Farbe * 0.9, wand);''', ein, mehr=[('RauAus', 'FLOAT1'), ('MetallAus', 'FLOAT1')])
    s.an('BASE_COLOR', c)
    s.an('ROUGHNESS', (c, 'RauAus'))
    s.an('METALLIC', (c, 'MetallAus'))
    s.fertig()


def karte(s, name, sonst):
    return s.knoten('TextureSampleParameter2D', parameter_name=name, texture=unreal.EditorAssetLibrary.load_asset('{}/Bilder/{}'.format(WURZEL, sonst)))


def mit_bild():
    s = Stoff('M_Bild', two_sided=True)
    c = s.code('return Farbe * Bild * float3(R, G, B);', {'Farbe': s.farbe('Farbe', 1, 1, 1), 'Bild': karte(s, 'Bild', 'T_0'), 'R': s.instanz(0, 1.0), 'G': s.instanz(1, 1.0), 'B': s.instanz(2, 1.0)})
    s.an('BASE_COLOR', c)
    s.an('ROUGHNESS', s.zahl('Rau', 0.8))
    s.an('METALLIC', s.zahl('Metall', 0.0))
    s.an('EMISSIVE_COLOR', s.code('return Leuchten * Bild * 2.0;', {'Leuchten': s.farbe('Leuchten', 0, 0, 0), 'Bild': karte(s, 'Leuchtbild', 'T_1')}))
    s.fertig()


def leuchtend():
    s = Stoff('M_Leuchten', shading_model=unreal.MaterialShadingModel.MSM_UNLIT)
    s.an('EMISSIVE_COLOR', s.code('return Farbe * float3(R, G, B) * 6.0;', {'Farbe': s.farbe('Farbe', 1, 1, 1), 'R': s.instanz(0, 1.0), 'G': s.instanz(1, 1.0), 'B': s.instanz(2, 1.0)}))
    s.fertig()
    s = Stoff('M_Schirm', shading_model=unreal.MaterialShadingModel.MSM_UNLIT, two_sided=True)
    s.an('EMISSIVE_COLOR', s.code('return Farbe * Bild * 5.0;', {'Farbe': s.farbe('Farbe', 1, 1, 1), 'Bild': karte(s, 'Bild', 'T_0')}))
    s.fertig()
    s = Stoff('M_Flamme', shading_model=unreal.MaterialShadingModel.MSM_UNLIT, blend_mode=unreal.BlendMode.BLEND_ADDITIVE, two_sided=True)
    s.an('EMISSIVE_COLOR', s.code('float f = saturate(abs(dot(N, V)));\nreturn (Farbe * 6.0 + 5.0 * f * f) * f * f;', {'Farbe': s.farbe('Farbe', 0.2, 0.6, 1), 'N': s.knoten('VertexNormalWS'), 'V': s.knoten('CameraVectorWS')}))
    s.fertig()


def durchsichtig():
    s = Stoff('M_Glas', blend_mode=unreal.BlendMode.BLEND_TRANSLUCENT, two_sided=True, translucency_lighting_mode=unreal.TranslucencyLightingMode.TLM_SURFACE_PER_PIXEL_LIGHTING)
    s.an('BASE_COLOR', s.farbe('Farbe', 0.4, 0.5, 0.8))
    s.an('OPACITY', s.zahl('Deckkraft', 0.3))
    s.an('ROUGHNESS', s.zahl('Rau', 0.08))
    s.an('METALLIC', s.zahl('Metall', 0.0))
    s.fertig()


def wasser():
    s = Stoff('M_Wasser', tangent_space_normal=False)
    c = s.code('''
// Wellen mit ganzen Umläufen je Kachel, dadurch ohne Naht
float2 p = Raum.xy * 6.28318;
float2 h = 0.0;
for (int i = 0; i < 14; i++)
{
    float a = i * 2.39996;
    float2 k = round(float2(cos(a), sin(a)) * (2.0 + i * 2.3));
    float l = max(length(k), 1.0);
    h += k / l * cos(dot(k, p) + Zeit * sqrt(l) * 0.9 + i * 1.7) * 0.03;
}
h /= 1.0 + Tiefe * 0.00012;
return normalize(float3(-h, 1.0));''', {'Raum': s.raum(6000.0), 'Zeit': s.knoten('Time'), 'Tiefe': s.knoten('PixelDepth')})
    s.an('NORMAL', c)
    s.an('BASE_COLOR', s.farbe('Farbe', 0.02, 0.06, 0.1))
    s.an('ROUGHNESS', s.knoten('Constant', r=0.09))
    s.an('METALLIC', s.knoten('Constant', r=0.0))
    s.fertig()


def laub():
    s = Stoff('M_Laub', two_sided=True, shading_model=unreal.MaterialShadingModel.MSM_TWO_SIDED_FOLIAGE)
    ein = {'Farbe': s.farbe('Farbe', 1, 1, 1), 'Ecke': s.knoten('VertexColor'), 'Raum': s.raum(400.0), 'R': s.instanz(0, 1.0), 'G': s.instanz(1, 1.0), 'B': s.instanz(2, 1.0)}
    c = s.code(RAUSCHEN + 'float3 f = Farbe * pow(abs(Ecke), 2.2) * float3(R, G, B) * (0.55 + 0.9 * grob);\nDurch = f * 0.6;\nreturn f;', ein, mehr=[('Durch', 'FLOAT3')])
    s.an('BASE_COLOR', c)
    s.an('SUBSURFACE_COLOR', (c, 'Durch'))
    s.an('ROUGHNESS', s.knoten('Constant', r=0.75))
    s.fertig()


def anzug():
    # Farbe steht in den Ecken, Metall/Rauheit im ersten, Klarlack/Leuchten im zweiten Bildkoordinatensatz
    s = Stoff('M_Anzug', two_sided=True, shading_model=unreal.MaterialShadingModel.MSM_CLEAR_COAT)
    c = s.code('''
float3 f = pow(abs(Ecke), 2.2);
Metall = A.x; Rauheit = clamp(A.y, 0.08, 1.0); Lack = B.x; Licht = f * B.y * 9.0;
return f;''', {'Ecke': s.knoten('VertexColor'), 'A': s.knoten('TextureCoordinate', coordinate_index=0), 'B': s.knoten('TextureCoordinate', coordinate_index=1)},
        mehr=[('Metall', 'FLOAT1'), ('Rauheit', 'FLOAT1'), ('Lack', 'FLOAT1'), ('Licht', 'FLOAT3')])
    s.an('BASE_COLOR', c)
    s.an('METALLIC', (c, 'Metall'))
    s.an('ROUGHNESS', (c, 'Rauheit'))
    s.an('EMISSIVE_COLOR', (c, 'Licht'))
    # Nicht jede Version gibt die Klarlack-Eingänge an Python weiter. Ohne sie wäre alles gleich glänzend, dann lieber gewöhnlicher Lack
    try:
        s.an('CUSTOM_DATA0', (c, 'Lack'))
        s.an('CUSTOM_DATA1', s.knoten('Constant', r=0.12))
    except Exception:
        s.m.set_editor_property('shading_model', unreal.MaterialShadingModel.MSM_DEFAULT_LIT)
    s.fertig()


def netze():
    fertig = unreal.KestrelImport.baue_netze()
    if not fertig:
        raise RuntimeError('keine Netze gebaut')
    unreal.EditorAssetLibrary.save_directory(WURZEL + '/Stadt', only_if_is_dirty=False, recursive=True)


versuche('Verzeichnis', lambda: unreal.AssetRegistryHelpers.get_asset_registry().search_all_assets(True))
for was, tu in [
    ('Bilder', bilder), ('M_Stein', lambda: stein('M_Stein', False)), ('M_SteinDoppelt', lambda: stein('M_SteinDoppelt', True)), ('M_Fassade', fassade),
    ('M_Etagen', etagen), ('M_Bild', mit_bild), ('M_Leuchten', leuchtend), ('M_Glas', durchsichtig), ('M_Wasser', wasser), ('M_Laub', laub), ('M_Anzug', anzug), ('Netze', netze),
]:
    versuche(was, tu)

os.makedirs(os.path.dirname(MARKE), exist_ok=True)
with open(MARKE, 'w', encoding='utf-8') as datei:
    datei.write('Fehler: ' + ', '.join(fehler) if fehler else 'alles eingerichtet')
unreal.log('Kestrel: fertig, Fehler: {}'.format(', '.join(fehler) or 'keine'))
