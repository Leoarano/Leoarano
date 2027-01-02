"""Motor de Lumbre Data Generator.

Convierte texto en español en preguntas y respuestas con reglas lingüísticas y
plantillas. Solo usa la biblioteca estándar: ni IA, ni APIs, ni red.

El texto se procesa por bloques, así que la memoria depende de la cantidad de
preguntas pedida y no del tamaño del archivo.

También funciona en la terminal:
    python3 motor.py libro.txt -n 200 -o resultado.jsonl
"""
import codecs
import heapq
import json
import re
import unicodedata
from hashlib import blake2b

MAXIMO = 50_000          # tope de preguntas por generación
BLOQUE = 256 * 1024      # bytes que se analizan de una vez
MAX_PARRAFO = 200_000    # corta "párrafos" gigantes sin saltos de línea

TIPOS = {
    "definicion": "Definición",
    "persona": "Quién",
    "fecha": "Cuándo",
    "lugar": "Dónde",
    "cantidad": "Cuántos",
    "causa": "Por qué",
    "dato": "Dato",
}


def conjunto(texto):
    return frozenset(texto.split())


# ------------------------------------------------------------------ léxico

ARTICULOS = conjunto("el la los las un una unos unas")
MESES = ("enero febrero marzo abril mayo junio julio agosto septiembre setiembre "
         "octubre noviembre diciembre")

# Palabras que no pueden abrir un sujeto comprensible fuera de su contexto.
NO_SUJETO = conjunto("""
a al ante bajo con contra de del desde durante en entre hacia hasta para por según sin sobre tras
mediante y e o u ni pero mas sino aunque porque pues que si como cuando cuándo donde dónde mientras
apenas luego entonces así ahora hoy ayer mañana después antes además también tampoco ya aún todavía
siempre nunca jamás quizá quizás tal no sí muy más menos tan tanto tanta tantos tantas casi solo sólo
este esta estos estas ese esa esos esas aquel aquella aquellos aquellas esto eso aquello él ella ellos
ellas ello yo tú usted ustedes nosotros nosotras vosotros me te se le les lo nos os su sus mi mis tu tus
nuestro nuestra nuestros nuestras dicho dicha dichos dichas mismo misma otro otra otros otras ambos
ambas algunos algunas alguno alguna algún ninguno ninguna ningún nada nadie alguien algo todo toda todos
todas cada cualquier cualquiera varios varias muchos muchas mucho mucha pocos pocas poco poca quien
quién quienes cual cuál cuales qué cuyo cuya cuanto cuánto hay había hubo es son era eran fue fueron
ha han hemos aquí allí allá ahí incluso finalmente primero segundo tercero finalmente capítulo figura
tabla nota ver véase ejemplo
""")
# Referencias a algo dicho antes: la pregunta no se entendería por sí sola.
DEICTICOS = conjunto("""este esta estos estas ese esa esos esas aquel aquella aquellos aquellas esto eso
dicho dicha dichos dichas su sus mi mis tu tus nuestro nuestra mismo misma mismos mismas otro otra otros
otras anterior siguiente ambos ambas cuyo cuya él ella ellos ellas yo usted tal tales primero primera
segundo segunda último última""")
# Palabras que rompen un grupo nominal simple.
ROMPE_GN = conjunto("""que se no cuando si como donde porque pero mientras aunque ya también tampoco
solo sólo siempre nunca le les lo me te nos pues según hasta desde durante tras ni o sino quien quienes
cuyo cuya así aún todavía muy más menos luego después antes casi apenas ahora entonces además hay es son
era eran está están tiene tienen puede pueden debe deben ha han había""")
FINAL_GN_MALO = ARTICULOS | conjunto("a al de del en con para por sin sobre entre y e o que su sus")

NOMBRES = conjunto("""
adela adolfo adrián agustín alan albert alberto alejandra alejandro alexander alfonso alfred alfredo
alicia álvaro amelia américo ana andrea andrés ángel ángela antonio antoni ariel arturo augusto aurora
bartolomé beatriz benito benjamin benjamín bernardo blas camila camilo carl carla carlos carmen carolina
catalina cecilia césar charles christopher clara claude claudia claudio cristina cristóbal daniel david
diana diego domingo eduardo edward elena elisa elizabeth emilia emiliano emilio emily enrique ernest
ernesto esteban eugenio eva federico felipe fernando fidel francis francisca francisco franz frida
friedrich gabriel gabriela galileo george gerardo gloria gonzalo gregorio guillermo gustavo hans héctor
henry hernán hernando hugo ignacio inés irene isaac isabel isabella ismael iván jacinto jacques jaime
james jane javier jean jesús joan joaquín johann johannes john jorge josé joseph josefa josefina juan
juana julia julián julieta julio karl laura leonardo leonor leopoldo lorenzo louis lucas lucía luis luisa
manuel manuela marcos margarita maría mariana mariano marie mario martha martín mary mateo max máximo
mercedes michael miguel mónica napoleón nicolás nikola octavio olga óscar pablo patricia paul pedro peter
pierre porfirio rafael ramón raquel raúl ricardo rita robert roberto rodrigo rosa rosalía rosario rubén
salvador samuel santiago sara sebastián sergio sigmund silvia simón sofía susana teresa thomas tomás
valentina vasco vicente víctor victoria vincent violeta virginia william wolfgang
""")
OFICIOS = conjunto("""
abogado abogada actor actriz arqueólogo arqueóloga arquitecto arquitecta astronauta astrónomo astrónoma
bailarín bailarina biólogo bióloga bioquímico bioquímica botánico botánica cantante capitán científico
científica cineasta compositor compositora conquistador cosmonauta dibujante dictador diplomático director
directora doctor doctora dramaturgo dramaturga economista emperador emperatriz enfermera enfermero ensayista
escritor escritora escultor escultora explorador exploradora faraón filósofo filósofa físico física
fotógrafo fotógrafa futbolista general geógrafo geógrafa gobernador historiador historiadora humanista
ingeniero ingeniera inventor inventora jurista líder lingüista matemático matemática médico médica militar
ministro ministra monarca músico música naturalista navegante novelista papa periodista pianista pintor
pintora poeta poetisa político política presidente presidenta princesa príncipe profesor profesora
psicólogo psicóloga químico química reina revolucionario revolucionaria rey sacerdote santo santa sociólogo
socióloga teólogo teóloga virrey
""")
# Sustantivos que se preguntan con «¿Cuál es…?»
RELACIONALES = conjunto("""
capital causa clave consecuencia diferencia dimensión distancia duración edad efecto elemento extensión fin
finalidad forma fórmula función idioma importancia lema longitud meta misión moneda motivo nombre objetivo
objeto origen peso población principio problema propiedad propósito razón resultado riesgo rol síntoma
solución superficie tamaño tarea temperatura tema título unidad utilidad uso valor velocidad ventaja
desventaja característica papel símbolo sede
""")

# Verbos frecuentes en presente/imperfecto. Los pretéritos se reconocen por terminación.
VERBOS = conjunto("""
es son era eran está están estaba estaban tiene tienen tenía tenían posee poseen poseía contiene contienen
contenía incluye incluyen incluía produce producen producía provoca provocan causa causan genera generan
permite permiten permitía ayuda ayudan representa representan simboliza significa significan regula regulan
controla controlan transporta transportan protege protegen estudia estudian describe describen explica
explican mide miden pesa pesan dura duran cuesta cuestan ocupa ocupan alcanza alcanzan vive viven habita
habitan ocurre ocurren sucede suceden existe existen depende dependen consiste consisten consta constan
cuenta cuentan sirve sirven funciona funcionan forma forman abarca abarcan alberga albergan comprende
comprenden convierte convierten transforma transforman absorbe absorben libera liberan almacena almacenan
recibe reciben envía envían realiza realizan cumple cumplen utiliza utilizan usa usan emplea emplean
necesita necesitan requiere requieren aumenta aumentan disminuye disminuyen crece crecen muere mueren nace
nacen cambia cambian afecta afectan facilita facilitan favorece favorecen impide impiden evita evitan reduce
reducen mejora mejoran conecta conectan une unen separa separan rodea rodean cubre cubren bombea bombean
filtra filtran defiende defienden establece establecen define definen garantiza garantizan reconoce
reconocen prohíbe prohíben desemboca desembocan limita limitan se_compone emite emiten gira giran orbita
orbitan refleja reflejan considera consideran debe deben puede pueden suele suelen hace hacen hacía tarda
tardan migra migran emigra hiberna hierve hierven flota flotan
había habían podía podían debía debían vivía vivían ocupaba ocupaban controlaba usaba usaban utilizaba
utilizaban servía representaba
fue fueron hizo hicieron tuvo tuvieron dijo dijeron produjo produjeron introdujo condujo redujo tradujo
redujeron tradujeron introdujeron condujeron dijeron puso pusieron propuso propusieron compuso supuso
impuso estuvo estuvieron pudo pudieron quiso quisieron vino vinieron supo supieron hubo obtuvo obtuvieron
mantuvo sostuvo detuvo contuvo trajo trajeron dio dieron vio vieron ha han
""")
TRANSITIVOS = {  # presente seguro para «¿Qué <verbo> X?»
    v for v in """contiene contienen incluye incluyen produce producen provoca provocan causa causan genera
    generan permite permiten representa representan simboliza significa significan regula regulan controla
    controlan transporta transportan protege protegen estudia estudian describe describen explica explican
    abarca abarcan alberga albergan comprende comprenden absorbe absorben libera liberan almacena almacenan
    utiliza utilizan usa usan emplea emplean necesita necesitan requiere requieren facilita facilitan
    favorece favorecen impide impiden evita evitan reduce reducen mejora mejoran establece establecen
    garantiza garantizan reconoce reconocen prohíbe prohíben emite emiten bombea bombean filtra filtran
    realiza realizan cumple cumplen""".split()
}
NO_QUIEN = conjunto("""nació murió falleció vivió llegó fue quedó ocurrió sucedió existió viajó creció resultó
dijo hubo estuvo regresó volvió permaneció tuvo pareció comenzó empezó terminó acabó siguió continuó ha""")
ABREV = conjunto("""sr sra srta dr dra d da lic ing prof profa gral cap art arts núm num nro no pág págs p pp vol
ed eds cf ej fig tel av avda aprox ee dept depto st mr mrs ms jr ud uds vs cía mons fr sto sta min máx""")

MAY = "A-ZÁÉÍÓÚÜÑ"
RE_PALABRA = re.compile(r"[^\W_]+(?:[-'’.][^\W_]+)*", re.U)
RE_PRET = re.compile(r"^[a-zñáéíóúü]{2,}(?:ó|aron|ieron|eron|uyeron)$")
RE_PARTICIPIO = re.compile(r"(?:ad|id|st|ch|rt|ert|uest|rit|ot|elt)[oa]s?$")
RE_FIN = re.compile(r"[.!?…]+[\"»”’)\]]*\s+(?=[\"«“¿¡(\[—-]*[" + MAY + r"0-9])")
RE_VINETA = re.compile(r"^\s*(?:[-–—•*·▪●]|\d{1,3}[.)]|[a-zA-Z][.)])\s+")
NUM_PAL = ("dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|trece|catorce|quince|dieciséis|"
           "diecisiete|dieciocho|diecinueve|veinte|treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|"
           "noventa|cien|doscientos|doscientas|quinientos|mil")
ANIO = r"(?:1\d{3}|20\d{2})"
AC = r"(?:\s+(?:a|d)\.\s?C\b\.?)"
RE_FECHA = re.compile(
    r"\b(?P<dia>(?:el\s+)?\d{1,2}\s+de\s+(?:" + MESES.replace(" ", "|") + r")\s+(?:de|del)\s+" + ANIO + r")\b"
    r"|\b(?P<mes>en\s+(?:" + MESES.replace(" ", "|") + r")\s+(?:de|del)\s+" + ANIO + r")\b"
    r"|\b(?P<anio>en\s+(?:el\s+año\s+\d{1,4}" + AC + r"?|(?:el\s+)?\d{1,4}" + AC + "|" + ANIO + r"))(?!\w|\s*(?:[-–,.]\d|%|[a-zñáéíóú]+os\b))", re.I)
RE_CANT = re.compile(
    r"^(?P<cal>(?:(?:más|menos|cerca|alrededor) de|unos|unas|aproximadamente|casi|hasta|solo|sólo)\s+)?"
    r"(?P<num>\d{1,3}(?:[. ]\d{3})+|\d+(?:[.,]\d+)?|" + NUM_PAL + r")"
    r"(?P<mil>(?:\s+mil)?(?:\s+mill(?:ones|ón)(?:\s+de)?)?)\s+(?P<sust>[a-zñáéíóúü]{3,}s)\b", re.I)
MASC_A = conjunto("días idiomas planetas mapas problemas sistemas programas poemas temas climas kilogramas "
                  "cometas átomas dilemas teoremas síntomas")
FEM_OTROS = re.compile(r"(?:ciones|siones|dades|tades|tudes|veces|partes|calles|clases|especies|series|bases|"
                       r"razones|regiones|naves|noches|leyes|redes|torres|fases|imágenes|flores|mujeres|sedes|"
                       r"voces|luces|raíces|costumbres|manos|aves)$")
SUST_MALO = conjunto("más menos veces tras después antes años meses los las unos")


# ------------------------------------------------------------- utilidades

def limpiar(s):
    return re.sub(r"\s+", " ", s).strip()


def mayus(s):
    return s[:1].upper() + s[1:]


def sin_tildes(s):
    return "".join(c for c in unicodedata.normalize("NFD", s) if not unicodedata.combining(c))


def clave(pregunta):
    """Huella de una pregunta sin tildes, signos, mayúsculas ni artículos."""
    t = re.findall(r"\w+", sin_tildes(pregunta.lower()))
    t = " ".join(x for x in t if x not in ARTICULOS)
    return blake2b(t.encode(), digest_size=8).digest()


def es_verbo(p):
    return p in VERBOS or p.isalpha() and (len(p) > 3 and p != "varón" and bool(RE_PRET.match(p)))


NOMBRES_CON_ART = re.compile(r"^(?:El (?:Salvador|Cairo|Escorial|Alto|Greco|Callao)|La (?:Habana|Paz|Haya|Rioja|"
                             r"Meca|Mancha|Plata|Pampa)|Los Ángeles|Las Vegas|Las Palmas)\b")


def minus_articulo(s):
    """«La célula» → «la célula», sin tocar «La Habana»."""
    p = s.split(" ", 1)[0]
    if p.lower() in ARTICULOS and not NOMBRES_CON_ART.match(s):
        return p.lower() + s[len(p):]
    return s


def es_propio(s):
    pal = s.split()
    return bool(pal) and pal[0][:1].isupper() and pal[-1][:1].isupper() and all(
        w[:1].isupper() or w.lower() in ("de", "del", "la", "los", "las", "y", "von", "van", "da", "el", "e")
        for w in pal)


def es_persona(s):
    pal = s.split()
    if not pal:
        return False
    if pal[0].lower() in NOMBRES and es_propio(s) and len(pal) <= 7:
        return True
    return (pal[0].lower() in ("el", "la") and len(pal) >= 3 and pal[1].lower() in OFICIOS
            and es_propio(" ".join(pal[-1:])))


def sujeto_valido(s, max_pal=9):
    pal = s.split()
    if not 1 <= len(pal) <= max_pal or len(s) < 2 or re.search(r"[,;:()«»\"“”—]", s):
        return False
    bajas = [p.lower() for p in pal]
    if bajas[0] in NO_SUJETO or bajas[0].endswith("mente") or not pal[0][0].isupper():
        return False
    if re.search(r"(?:ando|iendo|yendo)$", bajas[0]) and bajas[0] not in NOMBRES:
        return False
    if bajas[-1] in FINAL_GN_MALO or (len(pal) == 1 and (bajas[0] in ARTICULOS or es_verbo(bajas[0]))):
        return False
    if len(pal) == 1 and re.search(r"\d", s):
        return False
    # «La Segunda Guerra Mundial» es un nombre propio; «la segunda guerra» depende del contexto
    return not any((b in DEICTICOS and not (i and p[0].isupper())) or b in ROMPE_GN
                   for i, (p, b) in enumerate(zip(pal, bajas)))


def numero_plural(s):
    pal = s.split()
    return pal[0].lower() in ("los", "las", "unos", "unas") or bool(re.search(r"\s[ye]\s", s))


def cortar_coma(s, minimo=2):
    """Se queda con la parte principal de una cláusula, antes de la primera coma."""
    i = re.search(r"[,;:]\s", s)
    if i and len(s[:i.start()].split()) >= minimo:
        return s[:i.start()]
    return s


# ------------------------------------------------------------ segmentación

def parrafos(lineas):
    """Une líneas cortadas a ancho fijo y separa títulos, viñetas y párrafos."""
    act, ultimo = "", 0  # párrafo en curso y largo de su última línea
    for cruda in lineas:
        linea = cruda.strip()
        if not linea:
            if act:
                yield act
            act = ""
            continue
        vineta = RE_VINETA.match(linea)
        if vineta and not re.match(r"[—–]\S", linea):
            if act:
                yield act
            act, ultimo = linea[vineta.end():], len(linea)
            continue
        if act:
            if act.endswith("-") and linea[0].islower() and len(act) > 1 and act[-2].isalpha():
                act, ultimo = act[:-1] + linea, len(linea)
                continue
            cerrada = act[-1] in ".!?…:"
            if linea[0].islower() or (not cerrada and ultimo >= 55) or (cerrada and ultimo >= 55 and len(linea) >= 30):
                act += " " + linea
                ultimo = len(linea)
                continue
            yield act
        act, ultimo = linea, len(linea)
    if act:
        yield act


def oraciones(parrafo):
    ini = 0
    for m in RE_FIN.finditer(parrafo):
        if parrafo[m.start()] == "." and m.group().strip() == ".":
            previa = parrafo[max(ini, m.start() - 14):m.start()].split(" ")[-1].lstrip("(«\"“")
            if previa in ("a", "d") and re.match(r"C\b", parrafo[m.end():]):
                continue  # «44 a. C.»
            if previa.lower() in ABREV or (len(previa) == 1 and previa.isupper()) or re.match(r"^(?:[A-Z]\.)+[A-Z]$", previa):
                continue
        yield parrafo[ini:m.end()].strip()
        ini = m.end()
    resto = parrafo[ini:].strip()
    if resto:
        yield resto


RE_TRAS_SE = re.compile(r"^(?:ha|han|[a-zñáéíóúü]{3,}(?:[aeó]|[aeo]n))$")


def grupo_verbal(pal, i):
    """Índice del verbo principal si en `i` empieza un grupo verbal; si no, None."""
    while i < len(pal) and pal[i] in ("no", "se", "le", "les"):
        if pal[i] == "se" and i + 1 < len(pal) and RE_TRAS_SE.match(pal[i + 1]):
            return i + 1
        i += 1
    return i if i < len(pal) and es_verbo(pal[i]) else None


def dividir(o):
    """Separa «sujeto + grupo verbal + resto». Devuelve None si no es una oración simple."""
    pal = o.split(" ")
    for i in range(min(13, len(pal))):
        j = grupo_verbal(pal, i) if i else None
        if j is not None:
            # «la causa», «una forma», «de cuenta»: sustantivos que parecen verbos
            if j == i and pal[i - 1].lower() in FINAL_GN_MALO:
                continue
            fin = j + 1
            if pal[j] in ("fue", "fueron", "ha", "han", "es", "son", "está", "están", "era", "eran", "había",
                          "habían", "estaba", "estaban"):
                while fin < len(pal) and fin < j + 3 and (RE_PARTICIPIO.search(pal[fin]) or pal[fin] == "sido") \
                        and pal[fin].lower() not in ("todo", "toda", "todos", "todas", "cada", "nada"):
                    fin += 1
            elif pal[j] in ("puede", "pueden", "debe", "deben", "suele", "suelen", "podía", "podían", "debía",
                            "debían", "pudo", "pudieron", "logró", "consiguió", "intentó", "decidió"):
                if fin < len(pal) and re.search(r"[aei]r(?:se)?$", pal[fin]):
                    fin += 1
            suj, verbo, resto = " ".join(pal[:i]), " ".join(pal[i:fin]), " ".join(pal[fin:])
            # incisos: «Ada Lovelace, matemática inglesa, escribió…» / «X (1815-1852) fue…»
            suj = re.sub(r"\s*\([^)]*\)", "", suj)
            inciso = re.match(r"^([^,]+), (?!y |o |e )[^,]+,$", suj)
            if inciso and " " in inciso.group(1):
                suj = inciso.group(1)
            if not sujeto_valido(suj):
                return None
            if re.search(r"\s[ye]\s", suj) and not re.search(r"n$|n ", verbo):
                return None
            return suj, verbo, resto
    return None


# ------------------------------------------------------------------ reglas

RE_COPULA = re.compile(r"^(es|son|fue|fueron|era|eran)$")
RE_GLOSARIO = re.compile(r"^([" + MAY + r"][^:.,;?!¿¡0-9]{2,50}): ([a-zñáéíóú" + MAY + r"].{24,})$")
NO_GLOSARIO = conjunto("""nota ejemplo ejemplos importante atención fuente autor autora título fecha resumen
objetivo objetivos introducción conclusión conclusiones pregunta respuesta materiales ingredientes
observación observaciones advertencia""")
RE_CAUSA = re.compile(r",? (porque|debido a|ya que|gracias a|a causa de|puesto que) ")
RE_LUGAR = re.compile(r"^en (?P<l>(?:(?:el|la|los|las) )?[^,.;:()]+)")
RE_VERBO_LUGAR = re.compile(
    r"^(?:nació|murió|falleció|vivió|se encuentran?|se localizan?|se ubican?|se sitúan?|se celebró|se originó|"
    r"se produjo|ocurrió|tuvo lugar|(?:está|están|estaba|fue|fueron) (?:situad|ubicad|localizad|enterrad|"
    r"fundad|celebrad|descubiert)[oa]s?|viven?|habitan?|desembocan?|se fundó|se desarrolló)$")
LUGAR_MALO = re.compile(r"^(?:peligro|crisis|general|parte|común|realidad|torno|el que|la que|los que|las que|"
                        r"el (?:mismo|siglo|año|momento|periodo|período|caso|marco)|la (?:época|década|misma|edad)|"
                        r"un |una |" + MESES.replace(" ", "|") + r"|invierno|verano|otoño|primavera|\d|paz|guerra|pleno)")


# Pretéritos que no admiten «¿Qué <verbo> X?» porque no llevan objeto directo.
SIN_OBJETO = NO_QUIEN | conjunto("""aumentó creció disminuyó bajó subió duró costó cayó entró salió pasó corrió
sonó apareció desapareció aumentaron crecieron disminuyeron bajaron subieron duraron costaron cayeron entraron
salieron pasaron corrieron aparecieron desaparecieron nacieron murieron llegaron quedaron ocurrieron sucedieron
fueron volvieron regresaron viajaron comenzaron empezaron terminaron acabaron hubieron estuvieron parecieron
resultaron vivieron existieron gustó gustaron faltó faltaron bastó han""")
DECLARATIVOS = conjunto("""dijo dijeron afirmó afirmaron demostró demostraron descubrió descubrieron explicó señaló
indicó concluyó sostuvo propuso declaró anunció aseguró reconoció comprobó creyó pensó indica indican muestra
muestran demuestra demuestran afirma afirman sostiene sostienen dice dicen establece establecen explica señala""")
RE_TIEMPO = re.compile(r"^(?:(?:el|la|los|las|un|una|unos|unas|este|esta) )?(?:lunes|martes|miércoles|jueves|viernes|sábado|"
                       r"domingo|noche|mañana|tarde|día|días|semana|mes|año|años|vez|veces|\d{1,2} de|poco|siglo|horas?|minutos?)\b")
RE_ADJETIVO = re.compile(r"^(?:(?:muy|más|menos|bastante|tan) )?[a-zñáéíóúü]{3,}(?:[oa]s?|[eln]|les|nes|tes|res|bles?)\b")


CATEGORIAS = conjunto("""animales plantas organismos microorganismos células sustancias seres aves reptiles peces
insectos mamíferos compuestos moléculas enfermedades estructuras regiones elementos herramientas proteínas máquinas
programas objetos instrumentos órganos tejidos minerales rocas metales gases partículas cuerpos dispositivos
instituciones empresas textos documentos obras números figuras conjuntos sistemas fenómenos""")


def sin_segundo_verbo(resto):
    """«la sangre y produce bilis» → «la sangre»."""
    pal = resto.split(" ")
    for i in range(1, len(pal) - 1):
        if pal[i] in ("y", "e", "pero") and grupo_verbal(pal, i + 1) is not None:
            return " ".join(pal[:i]).rstrip(",")
    return resto


def generar(o):
    """Devuelve (tipo, pregunta, respuesta, puntos) para cada regla que encaja en la oración."""
    sal = []
    cuerpo = o.rstrip(".").strip()

    g = RE_GLOSARIO.match(cuerpo)
    if g:
        t, d = g.groups()
        pal = t.lower().split()
        if len(pal) <= 5 and not set(pal) & NO_GLOSARIO and pal[0] not in NO_SUJETO and not any(
                es_verbo(p) for p in pal):
            sal.append(("definicion", f"¿Cómo se define «{t}»?", mayus(d) + ".", 3))
        return sal

    # «En 1492, Cristóbal Colón llegó a América»
    fecha_ini = None
    m = RE_FECHA.match(cuerpo)
    if m:
        resto = cuerpo[m.end():].lstrip(", ")
        if resto and (resto[0].isupper() or resto.split(" ")[0] in ARTICULOS):
            fecha_ini, cuerpo = m, mayus(resto)

    d = dividir(cuerpo)
    if not d:
        return sal
    suj, verbo, resto = d
    if " que " not in resto and not RE_CAUSA.search(resto):
        resto = sin_segundo_verbo(resto)
    s = minus_articulo(suj)
    persona, plural = es_persona(suj), numero_plural(suj)
    bajas_resto = set(resto.lower().split())

    # --- causa -----------------------------------------------------------
    m = RE_CAUSA.search(" " + resto)
    if m and not (fecha_ini and "," in resto[:m.start()]):
        antes, causa = (" " + resto)[:m.start()].strip(), (" " + resto)[m.end():]
        if len(causa.split()) >= 3 and "," not in antes and len(antes.split()) <= 14:
            sal.append(("causa", f"¿Por qué {verbo} {s} {antes}", mayus(f"{m.group(1)} {causa}."), 3))

    # --- cuándo ----------------------------------------------------------
    fechas = list(RE_FECHA.finditer(resto))
    fm, nucleo = None, None
    if fecha_ini and not fechas:
        fm, nucleo = fecha_ini, cortar_coma(resto)
    elif not fecha_ini and len(fechas) == 1:
        fm = fechas[0]
        previo, post = resto[:fm.start()].rstrip(" ,"), resto[fm.end():]
        if "," not in previo and " que " not in f" {previo} ":
            post = "" if re.match(r"\s*(?:[,;:(]|y |e |cuando |donde |por lo que )", post) else cortar_coma(post, 0)
            nucleo = limpiar(previo + " " + post)
    if fm and nucleo is not None and len(nucleo.split()) <= 18 and not RE_COPULA.match(verbo):
        quien = re.sub(r"\s+", " ", fm.group())
        intro = "En qué fecha" if fm.lastgroup == "dia" else "Cuándo" if fm.lastgroup == "mes" else "En qué año"
        if nucleo or verbo not in ("tuvo", "hizo"):
            sal.append(("fecha", f"¿{intro} {verbo} {s} {nucleo}", mayus(quien) + ".", 3))

    # --- dónde -----------------------------------------------------------
    if RE_VERBO_LUGAR.match(verbo) or (verbo == "tuvo" and resto.startswith("lugar ")):
        v, r = (verbo, resto) if verbo != "tuvo" else ("tuvo lugar", resto[6:])
        m = RE_LUGAR.match(r)
        if m and not LUGAR_MALO.match(m.group("l")):
            lugar = RE_FECHA.split(m.group("l"))[0]
            lugar = re.split(r" (?:y|que|donde|cuando|por|para|porque|durante|hacia|desde|hasta|a los) ", lugar + " ")[0].strip()
            lugar = re.sub(r" (?:el|en)$", "", lugar)
            if 1 <= len(lugar.split()) <= 9 and (re.search("[" + MAY + "]", lugar) or lugar.split()[0] in ARTICULOS) \
                    and lugar.split()[-1] not in FINAL_GN_MALO:
                sal.append(("lugar", f"¿Dónde {v} {s}", f"En {lugar}.", 3))

    # --- cuántos ---------------------------------------------------------
    con = verbo in ("cuenta", "cuentan", "contaba") and resto.startswith("con ")
    if con or verbo in ("tiene", "tienen", "tenía", "tenían", "posee", "poseen", "contiene", "contienen", "incluye",
                        "incluyen", "alberga", "abarca", "mide", "miden", "pesa", "pesan", "dura", "tarda", "ocupa",
                        "tuvo", "recibe", "produce", "alcanza", "necesita"):
        m = RE_CANT.match(resto[4:] if con else resto)
        if m and m.group("sust").lower() not in SUST_MALO - {"años", "meses"}:
            n = m.group("sust").lower()
            fem = (n.endswith("as") and n not in MASC_A) or bool(FEM_OTROS.search(n))
            cuant = "cuántas" if fem else "cuántos"
            preg = f"¿Con {cuant} {n} {verbo} {s}" if con else f"¿{mayus(cuant)} {n} {verbo} {s}"
            sal.append(("cantidad", preg, mayus(limpiar(m.group())) + ".", 3))

    # --- cópula: definición y dato ----------------------------------------
    if RE_COPULA.match(verbo) and resto:
        prim = resto.split(" ")[0].lower()
        cabeza = suj.split()[1 if suj.split()[0].lower() in ARTICULOS else 0].lower() if " " in suj else suj.lower()
        pals = resto.split()
        if cabeza in RELACIONALES:
            if re.search(r"\b(?:de|del|para)\b", s) and len(pals) <= 30 and prim not in ("muy", "tan", "más", "que"):
                sal.append(("dato", f"¿Cuál {verbo} {s}" if not plural else f"¿Cuáles {verbo} {s}",
                            mayus(re.sub(r"^de (?=\d)", "", resto)) + ".", 3))
        elif (prim in ARTICULOS or prim in CATEGORIAS) and len(pals) >= 3 and pals[1].lower() not in ("que", "mismo", "misma", "pena", "lástima"):
            pregunta = ("Quiénes" if plural else "Quién") if persona or (
                es_propio(suj) and pals[1].lower().strip(",") in OFICIOS) else "Qué"
            sal.append(("definicion", f"¿{pregunta} {verbo} {s}", mayus(resto) + ".", 3))
            # «París es la capital de Francia» / «X es el río más largo del mundo»
            unico = re.match(r"^((?:el|la|los|las) (?:capital|moneda|sede|símbolo) (?:de|del) [^,.;]+|(?:el|la|los|las) [^,.;]*?"
                             r"(?:\bmás [a-zñáéíóú]+|\bmayor(?:es)?|\bmejor)[^,.;]* (?:de|del) [^,.;]+|(?:el|la) (?:primer[oa]?|"
                             r"únic[oa]) [^,.;]{6,})", resto)
            if unico and len(unico.group(1).split()) <= 14 and es_propio(re.sub(r"^(?:El|La|Los|Las) ", "", suj)) \
                    and not persona and not DEICTICOS - conjunto("primero primera segundo segunda") & set(unico.group(1).split()):
                # «una de las…» no es único; aquí siempre hay artículo determinado
                u = re.split(r" (?:y|que) ", unico.group(1))[0]
                sal.append(("dato", f"¿{'Cuáles' if plural else 'Cuál'} {verbo} {u}", suj + ".", 3))

    # --- quién -----------------------------------------------------------
    m = re.search(r"\bpor ((?:(?:el|la) )?[" + MAY + r"][^,.;:]*?)(?= (?:en|durante|entre|a|para|con|como|desde|que|tras|hacia) |$|[,.;:])", resto)
    if m and re.match(r"^(?:fue|fueron|ha sido|han sido) \w+[oa]s?$", verbo) and es_persona(mayus(m.group(1))):
        previo = resto[:m.start()].strip()
        if "," not in previo:
            sal.append(("persona", f"¿Por quién {verbo} {s} {previo}", mayus(f"por {m.group(1)}."), 3))
    if persona and resto and not con and not RE_COPULA.match(verbo) and verbo.split()[0] not in NO_QUIEN \
            and RE_PRET.match(verbo.split()[-1]) and verbo.split()[0] not in ("se", "no", "le", "les"):
        r = cortar_coma(resto, 2)
        if len(r.split()) >= 2 and not bajas_resto & {"su", "sus"}:
            sal.append(("persona", f"¿{'Quiénes' if plural else 'Quién'} {verbo} {r}", suj + ".", 3))

    # --- dato: qué hace, para qué sirve, de qué se compone --------------------
    if verbo in TRANSITIVOS and resto and not (RE_CANT.match(resto)) and len(resto.split()) >= 2 \
            and resto.split(" ")[0] not in ("que", "en", "a", "por", "como", "mucho", "más"):
        sal.append(("dato", f"¿Qué {verbo} {s}", mayus(resto) + ".", 2))
    m = re.match(r"^para (.{6,})", resto)
    if m and verbo in ("sirve", "sirven", "se utiliza", "se utilizan", "se usa", "se usan", "se emplea", "se emplean",
                       "servía", "es utilizado", "es utilizada", "se utilizaba"):
        sal.append(("dato", f"¿Para qué {verbo} {s}", mayus(resto) + ".", 3))
    m = re.match(r"^(de|en|por) (.{6,})", resto)
    if m and ((m.group(1) == "de" and verbo in ("consta", "constan", "se compone", "se componen", "depende", "dependen"))
              or (m.group(1) == "en" and verbo in ("consiste", "consisten", "se divide", "se dividen", "se basa",
                                                    "se basan", "se transforma", "se convierte"))
              or (m.group(1) == "por" and re.match(r"^(?:está|están) (?:formad|compuest|constituid|integrad)", verbo))):
        interr = "Cómo" if m.group(1) == "por" else mayus(m.group(1)) + " qué"
        sal.append(("dato", f"¿{interr} {verbo} {s}", mayus(resto) + ".", 3))

    # --- reglas de apoyo, solo si ninguna anterior encajó ----------------------
    if not sal and resto:
        sal += apoyo(s, verbo, resto, persona)
    return sal


def apoyo(s, verbo, resto, persona):
    pal = resto.split(" ")
    prim, v = pal[0].lower(), verbo.split(" ")
    if v[0] in ("no", "le", "les") or prim in ("lo", "ni", "tan"):
        return []
    fin = mayus(resto) + "."
    if prim == "que" and verbo in DECLARATIVOS and len(pal) >= 4:
        return [("dato", f"¿Qué {verbo} {s}", fin, 2)]
    if verbo in ("se llama", "se llaman", "se llamaba", "se denomina", "se denominan"):
        return [("dato", f"¿Cómo {verbo} {s}", fin, 3)]
    if v[0] in ("puede", "pueden", "debe", "deben") and len(v) == 2 and re.search(r"[aei]r$", v[1]) and v[1] != "ser":
        return [("dato", f"¿Qué {v[0]} hacer {s}", f"{mayus(v[1])} {resto}.", 2)]
    if RE_COPULA.match(verbo) and len(pal) <= 16 and prim not in OFICIOS and prim not in NO_SUJETO \
            and RE_ADJETIVO.match(resto):
        return [("dato", f"¿Cómo {verbo} {s}", fin, 1)]
    if re.match(r"^(?:llegó|llegaron|viajó|viajaron|regresó|regresaron|volvió|volvieron|emigró|emigraron|huyó|huyeron|"
                r"se trasladó|se trasladaron|se mudó|se mudaron)$", verbo):
        m = re.match(r"^(al?(?: (?:la|los|las))? [" + MAY + r"]\w+(?: (?:(?:de|del|de la) )?[" + MAY + r"]\w+)*)", resto)
        if m:
            return [("lugar", f"¿Adónde {verbo} {s}", mayus(m.group(1)) + ".", 2)]
    pasado = RE_PRET.match(v[-1]) or v[-1] in ("hizo", "hicieron", "tuvo", "tuvieron", "produjo", "obtuvo", "dio", "dieron",
                                               "introdujo", "puso", "trajo", "redujo", "vio")
    if len(v) == 1 and pasado and verbo not in SIN_OBJETO and not RE_TIEMPO.match(resto) and len(pal) >= 2 and (
            prim in ARTICULOS or prim in ("su", "sus", "varios", "varias", "muchos", "muchas", "numerosos", "numerosas")
            or re.match(r"^[a-zñáéíóúü]{5,}[oa]s$", prim)):
        return [("dato", f"¿Qué {verbo} {s}", fin, 2)]
    if persona and RE_PRET.match(v[-1]) and len(pal) >= 2:
        return [("dato", f"¿Qué {'hicieron' if v[-1].endswith('ron') else 'hizo'} {s}", f"{mayus(verbo)} {resto}.", 1)]
    return []


RE_BASURA = re.compile(r"https?://|www\.|\S@\S|[{}<>|=\\_#]|\.{4,}|\bISBN\b|[!?¿¡—]|\[\d+\]")


def analizar(o):
    """Oración → lista de (tipo, pregunta, respuesta, puntos)."""
    o = re.sub(r"\[\d+\]", "", o)
    if not 20 <= len(o) <= 420 or o[-1] != "." or o.endswith("..") or not o[0].isupper():
        return [], o
    if RE_BASURA.search(o) or o.count("(") != o.count(")") or o.count("«") != o.count("»") or o.count('"') % 2:
        return [], o
    if o.isupper():
        return [], o
    res = []
    for tipo, p, r, pts in generar(o):
        p = limpiar(p).rstrip(" ,;:")
        if p.startswith("¿") and not p.endswith("?"):
            p += "?"
        r = limpiar(r).replace("..", ".")
        if 10 <= len(p) <= 220 and 2 <= len(r) <= 400:
            if len(r) > 280 or len(p) > 150:
                pts -= 1
            res.append((tipo, p, r, pts))
    return res, o


# --------------------------------------------------------------- generador

class Generador:
    """Recibe bytes por bloques y conserva las mejores preguntas de cada tipo.

    Cada tipo tiene su propio montículo limitado. Los empates se resuelven con una
    huella de la pregunta, que reparte la selección por todo el documento y hace que
    el mismo archivo dé siempre el mismo resultado.
    """

    def __init__(self, cantidad=50, unicas=True):
        self.cantidad = max(1, min(int(cantidad), MAXIMO))
        self.unicas = bool(unicas)
        self.vistas = set()
        self.monticulos = {t: [] for t in TIPOS}
        self.bytes = self.palabras = self.oraciones = self.encontradas = self.duplicadas = 0
        self.comunes = 0
        self.orden = 0
        self.archivo = ""

    def abrir(self, nombre):
        self.archivo = nombre
        self.resto = b""
        self.texto = ""
        self.cod = None
        self.multibyte = False

    def _decodificar(self, datos, fin):
        if self.cod is None:
            if datos[:2] in (b"\xff\xfe", b"\xfe\xff"):
                self.cod = codecs.getincrementaldecoder("utf-16")("replace")
            else:
                if datos[:3] == codecs.BOM_UTF8:
                    datos = datos[3:]
                self.cod = codecs.getincrementaldecoder("utf-8")("strict")
        estado = self.cod.getstate()
        try:
            t = self.cod.decode(datos, fin)
            self.multibyte = self.multibyte or not t.isascii()
            return t
        except UnicodeDecodeError as e:
            # UTF-8 con algún byte dañado, o un TXT antiguo de Windows
            datos = (estado[0] or b"") + datos
            if self.multibyte or not datos[:e.start].isascii():
                self.cod = codecs.getincrementaldecoder("utf-8")("replace")
            else:
                self.cod = codecs.getincrementaldecoder("cp1252")("replace")
            return self.cod.decode(datos, fin)

    def alimentar(self, datos, fin=False):
        datos = bytes(datos)
        self.bytes += len(datos)
        t = self.texto + self._decodificar(datos, fin).replace("\r\n", "\n").replace("\r", "\n").replace("\ufeff", "")
        if fin:
            self.texto = ""
        else:
            corte = t.rfind("\n\n")
            if corte < 0 and len(t) > MAX_PARRAFO:
                corte = max(t.rfind(".\n"), t.rfind(". "))
                corte = corte + 1 if corte >= 0 else t.rfind(" ")
                if corte <= 0:
                    corte = len(t)
            if corte < 0:
                self.texto = t
                return
            t, self.texto = t[:corte], t[corte:]
        self._procesar(t)

    def _procesar(self, t):
        self.palabras += len(t.split())
        self.comunes += len(re.findall(r" (?:el|la|los|las|de|del|que|en|una?) ", t))
        for par in parrafos(t.split("\n")):
            for o in oraciones(limpiar(par)):
                self.oraciones += 1
                res, o = analizar(o)
                for tipo, p, r, pts in res:
                    self._anadir(tipo, p, r, pts, o)

    def _anadir(self, tipo, p, r, pts, o):
        k = clave(p)
        if self.unicas:
            if k in self.vistas:
                self.duplicadas += 1
                return
            self.vistas.add(k)
        self.encontradas += 1
        self.orden += 1
        item = (pts, k, self.orden, p, r, o, self.archivo)
        h = self.monticulos[tipo]
        if len(h) < self.cantidad:
            heapq.heappush(h, item)
        else:
            heapq.heappushpop(h, item)

    def resultado(self):
        colas = {t: sorted(h) for t, h in self.monticulos.items()}
        elegidas = []
        while len(elegidas) < self.cantidad and any(colas.values()):  # turno rotatorio entre tipos
            for t in TIPOS:
                if colas[t] and len(elegidas) < self.cantidad:
                    elegidas.append((colas[t].pop(), t))
        elegidas.sort(key=lambda e: e[0][2])
        filas = [{"pregunta": i[3], "respuesta": i[4], "tipo": t, "contexto": i[5], "archivo": i[6]}
                 for i, t in elegidas]
        return {"filas": filas, "palabras": self.palabras, "oraciones": self.oraciones,
                "encontradas": self.encontradas, "duplicadas": self.duplicadas,
                "parece_espanol": self.palabras < 50 or self.comunes / max(1, self.palabras) > 0.03}


def quitar_duplicados(filas):
    vistas, sal = set(), []
    for f in filas:
        k = clave(f["pregunta"])
        if k not in vistas:
            vistas.add(k)
            sal.append(f)
    return sal


def a_txt(filas):
    return "\n\n".join(f"P: {f['pregunta']}\nR: {f['respuesta']}" for f in filas) + "\n"


def a_jsonl(filas):
    return "".join(json.dumps({**f, "tipo": TIPOS[f["tipo"]]}, ensure_ascii=False) + "\n" for f in filas)


def principal():
    import argparse
    import os
    import sys
    a = argparse.ArgumentParser(description="Genera preguntas y respuestas a partir de archivos TXT en español.")
    a.add_argument("archivos", nargs="+")
    a.add_argument("-n", "--cantidad", type=int, default=50, help=f"preguntas (máximo {MAXIMO})")
    a.add_argument("-o", "--salida", help="archivo .txt o .jsonl; sin esto, se muestra en pantalla")
    a.add_argument("--con-duplicados", action="store_true")
    x = a.parse_args()
    g = Generador(x.cantidad, not x.con_duplicados)
    for ruta in x.archivos:
        g.abrir(os.path.basename(ruta))
        with open(ruta, "rb") as f:
            while bloque := f.read(BLOQUE):
                g.alimentar(bloque)
            g.alimentar(b"", True)
    r = g.resultado()
    texto = a_jsonl(r["filas"]) if (x.salida or "").endswith(".jsonl") else a_txt(r["filas"])
    if x.salida:
        with open(x.salida, "w", encoding="utf-8") as f:
            f.write(texto)
    else:
        print(texto)
    print(f"{len(r['filas'])} preguntas de {r['palabras']} palabras ({r['duplicadas']} duplicadas omitidas)", file=sys.stderr)


if __name__ == "__main__":
    principal()
