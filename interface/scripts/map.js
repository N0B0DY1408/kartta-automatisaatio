// Luodaan kartta ja määritetään oletusnäkymä.
var map = L.map('map', {
    rotate: true,
    bearing: 135
}).setView([63.524705, 24.666208], 17);


// Kartalle lisätyt tekstimerkinnät.
let tekstimerkinnat = [];
let tekstimerkinnanSijainti = null;
let muokattavaTekstimerkinta = null;

// Karttapohjien määrittely.
const karttapohjat = {

    perus: L.tileLayer(
        'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
        {
            maxZoom: 19,
            attribution: '&copy; OpenStreetMap'
        }
    ),

    maasto: L.tileLayer(
        'https://kartta-julkaisupalvelu.tuikkamatias.workers.dev/maptiles/maasto/{z}/{y}/{x}.png',
        {
            maxNativeZoom: 16,
            maxZoom: 19,
            attribution: '&copy; Maanmittauslaitos'
        }
    ),

    satelliitti: L.tileLayer(
        'https://kartta-julkaisupalvelu.tuikkamatias.workers.dev/maptiles/satelliitti/{z}/{y}/{x}.png',
        {
            maxNativeZoom: 16,
            maxZoom: 19,
            attribution: '&copy; Maanmittauslaitos'
        }
    )
};


// Lisätään oletuksena peruskartta.
karttapohjat.perus.addTo(map);


// Karttapohjan valitsimen toiminta.
document.getElementById("karttapohjaSelect").addEventListener("change", function () {

    const valittuPohja = this.value;

    // Poistetaan nykyinen karttapohja.
    Object.values(karttapohjat).forEach(function (karttapohja) {
        map.removeLayer(karttapohja);
    });

    // Lisätään valittu karttapohja.
    karttapohjat[valittuPohja].addTo(map);
});

map.on("moveend", function () {
    scheduleAutosave();
});

map.on("zoomend", function () {
    scheduleAutosave();
});

// Karttatasojen näkyvyysasetukset
let naytaAlueetKartalla = false;
let naytaKojutKartalla = true;
let naytaParkitKartalla = true;

// Lisätään Geomanin piirtotyökalut kartalle
map.pm.addControls({
    position: "topleft",

    drawMarker: false,
    drawCircle: false,
    drawCircleMarker: false,
    drawPolyline: false,
    drawPolygon: false,
    drawText: false,

    drawRectangle: false,

    editMode: true,
    dragMode: true,
    removalMode: false,

    cutPolygon: false,
    rotateMode: true
});

// Lopettaa alueiden piirtämisen
function lopetaAlueidenPiirtotila() {

    if (!alueidenPiirtoKaynnissa) {
        return;
    }

    map.pm.disableDraw();

    alueidenPiirtoKaynnissa = false;

    console.log("Alueiden piirtotila pois käytöstä");
}


// Vaihtaa alueiden piirtotilan päälle tai pois
function vaihdaAlueidenPiirtotila() {

    if (alueidenPiirtoKaynnissa) {

        lopetaAlueidenPiirtotila();

    } else {

        // Poistetaan muut mahdolliset piirtotyökalut käytöstä.
        map.pm.disableDraw();

        // Aktivoidaan alueiden piirtäminen.
        map.pm.enableDraw("Polygon", {
            snappable: true,
            continueDrawing: true
        });

        alueidenPiirtoKaynnissa = true;

        console.log("Alueiden piirtotila käytössä");
    }
}

// Vaihtaa tekstimerkinnän lisäystilan päälle tai pois.
// Vaihtaa tekstimerkinnän lisäystilan päälle tai pois.
function vaihdaTekstimerkinnanLisaysTila() {

    if (tekstimerkinnanLisaysKaynnissa) {

        lopetaTekstimerkinnanLisaysTila();

    } else {

        // Poistetaan muut mahdolliset piirtotyökalut käytöstä.
        map.pm.disableDraw();

        // Aktivoidaan tekstimerkinnän lisäystila.
        tekstimerkinnanLisaysKaynnissa = true;

        console.log("Tekstimerkinnän lisäystila käytössä");
    }
}


// Lopettaa tekstimerkinnän lisäystilan.
function lopetaTekstimerkinnanLisaysTila() {

    tekstimerkinnanLisaysKaynnissa = false;

    console.log("Tekstimerkinnän lisäystila lopetettu");
}

let kojuPlacementEnabled = true;
window.kojuPlacementMode = false;

let kojupaikkaMaara = 1;
const kojupaikat = new Map();

let valittuKojupaikka = null;

map.on("click", function(event) {

    tekstimerkintaOtsikko.textContent = "Lisää tekstimerkintä";

    // Tekstimerkinnän lisääminen kartalle.
    if (tekstimerkinnanLisaysKaynnissa) {

        // Tallennetaan kartalta klikattu sijainti.
        tekstimerkinnanSijainti = event.latlng;

        // Tyhjennetään tekstikenttä.
        document.getElementById("tekstimerkintaInput").value = "";

        // Avataan oma tekstinsyöttöikkuna.
        document.getElementById("tekstimerkintaDialog").showModal();

        document.getElementById("tekstimerkintaInput").focus();

        return;
    }

    // Kojupaikka luodaan vain, kun lisäystila on aktivoitu.
    if (!window.kojuPlacementMode) return;

    // Ei luoda kojupaikkaa olemassa olevan karttakohteen päälle.
    if (
        event.originalEvent?.target?.closest(".leaflet-interactive")
    ) {
        return;
    }

    if (Number(kytkin.value) !== 0) return;
    if (!kojuPlacementEnabled) return;
    if (map.pm.globalRotateModeEnabled()) return;
    if (map.pm.globalEditModeEnabled()) return;
    if (map.pm.globalDragModeEnabled()) return;
    if (map.pm.globalRemovalModeEnabled()) return;

    // Etsitään seuraava vapaa kojupaikkanumero.
    while (kojupaikat.has(kojupaikkaMaara)) {
        kojupaikkaMaara++;
    }

    const paikkaNumber = kojupaikkaMaara++;

    luoKojupaikka(
        paikkaNumber,
        event.latlng
    );

});

// Luo tekstimerkinnän elementin ja sen muokkaustoiminnon.
function luoTekstimerkinnanElementti(merkinta) {

    const tekstielementti = document.createElement("div");

    tekstielementti.textContent = merkinta.teksti;

    tekstielementti.addEventListener("click", function () {
        console.log("Tekstimerkintää klikattu");
    });

    tekstielementti.addEventListener("dblclick", function () {
        console.log("Tekstimerkintää kaksoisklikattu");
    });

    // Kaksoisklikkaamalla avataan tekstin muokkaus.
    tekstielementti.addEventListener("dblclick", function (event) {

        console.log("Tekstimerkintää kaksoisklikattu");

        L.DomEvent.stop(event);

        muokattavaTekstimerkinta = merkinta;

        tekstimerkintaOtsikko.textContent = "Muokkaa tekstimerkintää";

        tekstimerkintaInput.value = merkinta.teksti;

        tekstimerkintaDialog.showModal();

        tekstimerkintaInput.focus();
        tekstimerkintaInput.select();

    });

    // Poistetaan tekstimerkintä hiiren oikealla painikkeella.
    tekstielementti.addEventListener("contextmenu", function (event) {

        event.preventDefault();
        event.stopPropagation();

        const vahvistus = confirm(
            "Haluatko varmasti poistaa tämän tekstimerkinnän?"
        );

        if (!vahvistus) {
            return;
        }

        // Poistetaan tekstimerkintä kartalta.
        if (merkinta.layer) {
            map.removeLayer(merkinta.layer);
        }

        // Poistetaan tekstimerkintä tallennettavasta taulukosta.
        tekstimerkinnat = tekstimerkinnat.filter(function (item) {
            return item.id !== merkinta.id;
        });

    });

    return tekstielementti;
}

// Tekstimerkinnän dialogin painikkeet.
const tekstimerkintaDialog = document.getElementById("tekstimerkintaDialog");
const tekstimerkintaOtsikko = document.getElementById("tekstimerkintaOtsikko");
const tekstimerkintaInput = document.getElementById("tekstimerkintaInput");
const tekstimerkintaTallenna = document.getElementById("tekstimerkintaTallenna");
const tekstimerkintaPeruuta = document.getElementById("tekstimerkintaPeruuta");

// Lisätään tekstimerkintä kartalle.
tekstimerkintaTallenna.addEventListener("click", function () {

    const teksti = tekstimerkintaInput.value.trim();

    if (!teksti) {
        return;
    }

    // Jos muokataan olemassa olevaa tekstimerkintää.
    if (muokattavaTekstimerkinta) {

        muokattavaTekstimerkinta.teksti = teksti;

        const tekstielementti = luoTekstimerkinnanElementti(
            muokattavaTekstimerkinta
        );

        muokattavaTekstimerkinta.layer.setIcon(
            L.divIcon({
                className: "kartta-tekstimerkinta",
                html: tekstielementti,
                iconSize: null
            })
        );

        muokattavaTekstimerkinta = null;

    } else {

        // Luodaan uusi tekstimerkintä.
        if (!tekstimerkinnanSijainti) {
            return;
        }

        const merkinta = {
            id: crypto.randomUUID(),
            teksti: teksti,
            lat: tekstimerkinnanSijainti.lat,
            lng: tekstimerkinnanSijainti.lng
        };

        const tekstielementti = luoTekstimerkinnanElementti(merkinta);

        const tekstikerros = L.marker(tekstimerkinnanSijainti, {
            icon: L.divIcon({
                className: "kartta-tekstimerkinta",
                html: tekstielementti,
                iconSize: null
            }),
            draggable: true
        }).addTo(map);

        merkinta.layer = tekstikerros;

        // Käsitellään kaksoisklikkaus suoraan Leaflet-markerissa.
        tekstikerros.on("dblclick", function (event) {

            L.DomEvent.stopPropagation(event);

            muokattavaTekstimerkinta = merkinta;

            tekstimerkintaOtsikko.textContent = "Muokkaa tekstimerkintää";
            tekstimerkintaInput.value = merkinta.teksti;

            tekstimerkintaDialog.showModal();

            tekstimerkintaInput.focus();
            tekstimerkintaInput.select();

        });

        tekstikerros.on("dragend", function () {

            const sijainti = tekstikerros.getLatLng();

            merkinta.lat = sijainti.lat;
            merkinta.lng = sijainti.lng;

        });

        tekstimerkinnat.push(merkinta);

    }

    tekstimerkintaDialog.close();
    tekstimerkinnanSijainti = null;

});

// Peruutetaan tekstimerkinnän lisääminen.
tekstimerkintaPeruuta.addEventListener("click", function () {
    muokattavaTekstimerkinta = null;
    tekstimerkintaDialog.close();
    tekstimerkinnanSijainti = null;
});

const parkingSection = document.getElementById("parkit");

let parkingCounter = 1;

const parkit = new Map();

// Parhaillaan piirrettävän pysäköintialueen tyyppi.
let aktiivinenParkkiTyyppi = null;

// Kun käyttäjä piirtää uuden muodon
map.on("pm:create", function (event) {

    const layer = event.layer;

    // Jos alueiden piirtotila on päällä,
    // käsitellään piirretty muoto alueena.
    if (alueidenPiirtoKaynnissa) {

        const id = `alue-${alueCounter}`;

        const koordinaatit = layer.getLatLngs()[0];

        const dialog = document.getElementById("alueenTunnusDialog");
        const input = document.getElementById("alueenTunnusInput");
        const tallenna = document.getElementById("alueenTunnusTallenna");
        const peruuta = document.getElementById("alueenTunnusPeruuta");

        input.value = "";

        dialog.showModal();

        tallenna.onclick = function () {

            const kirjain = input.value.trim().toUpperCase();

            if (!kirjain) {
                input.focus();
                return;
            }

            luoAlue(
                id,
                kirjain,
                "#2878C8",
                koordinaatit,
                layer
            );

            alueCounter++;

            dialog.close();
        };

        peruuta.onclick = function () {
            dialog.close();
            map.removeLayer(layer);
        };

        return;
    }

    // Muussa tapauksessa käsitellään se pysäköintialueena.
    luoparkki(
        parkingCounter,
        `Pysäköintialue #${parkingCounter}`,
        "",
        "",
        layer,
        null,
        aktiivinenParkkiTyyppi || "tavallinen"
    );

    parkingCounter++;

    // Nollataan aktiivinen parkkityyppi piirtämisen jälkeen.
    aktiivinenParkkiTyyppi = null;

});

const alueet = new Map();

let alueidenPiirtoKaynnissa = false;
let alueCounter = 1;

// Alueiden näyttäminen ja piilottaminen
function naytaAlueet(nakyvissa) {

    naytaAlueetKartalla = nakyvissa;

    alueet.forEach(function (alue) {

        if (nakyvissa) {
            alue.layer.addTo(map);
        } else {
            map.removeLayer(alue.layer);
        }

    });

}

// Fyysisten kojupaikkojen näyttäminen ja piilottaminen.
function naytaKojut(nakyvissa) {

    naytaKojutKartalla = nakyvissa;

    kojupaikat.forEach(function (paikka) {

        if (nakyvissa) {
            paikka.layer.addTo(map);
        } else {
            map.removeLayer(paikka.layer);
        }

    });

}

// Parkkipaikkojen näyttäminen ja piilottaminen
function naytaParkit(nakyvissa) {

    naytaParkitKartalla = nakyvissa;

    parkit.forEach(function (parkki) {

        if (nakyvissa) {
            parkki.layer.addTo(map);

            if (parkki.icon) {
                parkki.icon.addTo(map);
            }

            // Näytetään myös parkkialueen ajosuunta.
            if (parkki.directionLayer) {
                parkki.directionLayer.addTo(map);
            }

        } else {
            map.removeLayer(parkki.layer);

            if (parkki.icon) {
                map.removeLayer(parkki.icon);
            }

            // Piilotetaan myös parkkialueen ajosuunta.
            if (parkki.directionLayer) {
                map.removeLayer(parkki.directionLayer);
            }
        }

    });

}


map.on("pm:drawstart", function () {
    kojuPlacementEnabled = false;
});

map.on("pm:drawend", function () {
    kojuPlacementEnabled = true;
});

map.on("pm:globalrotatemodetoggled", function (event) {
    kojuPlacementEnabled = !event.enabled;
});

map.on("pm:globaldragmodetoggled", function (event) {
    kojuPlacementEnabled = !event.enabled;
});

map.on("pm:globaleditmodetoggled", function (event) {
    kojuPlacementEnabled = !event.enabled;
});

map.on("pm:globalremovalmodetoggled", function (event) {
    kojuPlacementEnabled = !event.enabled;
});

map.on("pm:globalcancel", function () {
    kojuPlacementEnabled = true;
});