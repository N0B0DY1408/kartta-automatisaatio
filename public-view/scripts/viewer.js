console.log("VIEWER.JS UUSI VERSIO 16.11.2026");

let map;
let stalls = new Map();
let stallElements = new Map();
let lastPlanJson = null;
let refreshInterval = null;

let selectedStallId = null;

let reservations = [];

async function loadPlan() {

    try {

        const response = await fetch(
            "https://kartta-julkaisupalvelu.tuikkamatias.workers.dev/plan",
            {
                cache: "no-store"
            }
        );

        console.log("JSON-vastaus:", response.status);
        console.log("JSON-tiedoston osoite:", response.url);

        if (!response.ok) {
            throw new Error(
                `JSON-tiedoston lataaminen epäonnistui. HTTP ${response.status}`
            );
        }

        const plan = await response.json();

        // Haetaan julkiset varaustiedot.
        const reservationResponse = await fetch(
            "https://kartta-julkaisupalvelu.tuikkamatias.workers.dev/reservation/public-list",
            {
                cache: "no-store"
            }
        );

        if (!reservationResponse.ok) {
            throw new Error("Varaustietojen hakeminen epäonnistui.");
        }

        const reservationData = await reservationResponse.json();

        reservations = reservationData.reservations || [];

        console.log("Julkiset varaukset:", reservations);

        console.log("Ladattu suunnitelma:", plan);

        if (!plan || typeof plan !== "object") {
            throw new Error("Suunnitelma puuttuu tai ei ole objekti.");
        }

        if (!plan.map) {
            throw new Error("Suunnitelmasta puuttuu map-osio.");
        }

        if (!plan.map.center) {
            throw new Error("Suunnitelmasta puuttuu kartan keskipiste.");
        }

        if (!Array.isArray(plan.kojupaikat)) {
            throw new Error("Suunnitelman kojupaikat eivät ole taulukko.");
        }

        // Tarkistetaan, onko suunnitelma muuttunut.
        const currentPlanJson = JSON.stringify({
            plan: plan,
            reservations: reservations
        });

        if (currentPlanJson === lastPlanJson) {
            console.log("Suunnitelma ei ole muuttunut.");
            return;
        }

        // Tallennetaan uuden suunnitelman sisältö vertailua varten.
        lastPlanJson = currentPlanJson;

        // Tyhjennetään vanhat karttamerkit ja valinnat.
        stalls.clear();
        stallElements.clear();
        selectedStallId = null;

        // Päivitetään sivun sisältö.
        document.getElementById("eventName").textContent = plan.name;

        // Yhdistetään kojupaikat ja niiden julkiset varaustiedot.
        const varatutKojut = plan.kojupaikat.map(function (paikka) {

            const varaus = reservations.find(function (item) {
                return item.stall_id === paikka.id;
            });

            return {
                ...paikka,
                varaus: varaus || null
            };

        }).filter(function (paikka) {

            return paikka.varaus &&
                ["reserved", "paid"].includes(paikka.varaus.status);

        });

        // Näytetään vain varatut kojut.
        createMap(plan, varatutKojut);
        createStallList(varatutKojut);
        createParkingAreas(plan.parkit || []);
        createTextAnnotations(plan.tekstimerkinnat || []);

        console.log("Kartta päivitettiin uudella suunnitelmalla.");

    } catch (error) {

        console.error("Kartan lataaminen epäonnistui:", error);

        document.getElementById("stallList").textContent =
            "Virhe: " + error.message;

    }
}



function createMap(plan, kojupaikat) {

    // Poistetaan mahdollinen aikaisempi Leaflet-kartta.
    if (map) {
        map.remove();
        map = null;
    }

    const mapContainer = document.getElementById("map");

    // Varmistetaan, ettei karttaelementissä ole vanhaa Leaflet-tilaa.
    if (mapContainer._leaflet_id) {
        delete mapContainer._leaflet_id;
    }

    const center = [
        plan.map.center.lat,
        plan.map.center.lng
    ];

    map = L.map(mapContainer).setView(center, plan.map.zoom);

    L.tileLayer(
        'https://kartta-julkaisupalvelu.tuikkamatias.workers.dev/maptiles/satelliitti/{z}/{y}/{x}.png',
        {
            maxNativeZoom: 16,
            maxZoom: 19,
            attribution: '&copy; Maanmittauslaitos'
        }).addTo(map);

    kojupaikat.forEach(function (paikka) {

        const coordinates = paikka.coordinates.map(function (corner) {
            return [
                corner.lat,
                corner.lng
            ];
        });

        // Luodaan ponnahdusikkunan sisältö.
        const popupContent = document.createElement("div");

        const popupTitle = document.createElement("strong");
        popupTitle.textContent = `Kojupaikka #${paikka.number}`;

        const stallName = document.createElement("p");
        stallName.textContent = paikka.varaus.stall_name || "Nimetön koju";

        popupContent.append(popupTitle, stallName);

        const stall = L.polygon(coordinates, {
            color: "#3388ff",
            weight: 2,
            fillColor: "#3388ff",
            fillOpacity: 0.35
        }).addTo(map);

        // Näytetään kojupaikan numero polygonin keskellä.
        const numeroMerkki = L.marker(
            L.latLngBounds(coordinates).getCenter(),
            {
                icon: L.divIcon({
                    className: "koju-numero",
                    html: `<div>${paikka.number}</div>`,
                    iconSize: [32, 32],
                    iconAnchor: [16, 16]
                }),
                interactive: false
            }
        ).addTo(map);

        stall.bindPopup(popupContent, {
            autoPan: false
        });

        // Tallennetaan kojupaikka pysyvän tunnisteen avulla.
        stalls.set(paikka.id, stall);

        // Kun kojupaikkaa painetaan, valitaan vastaava paikka listasta.
        stall.on("click", function () {
            selectStall(paikka.id, true);
        });

    });
}


function createStallList(kojupaikat) {

    const list = document.getElementById("stallList");

    list.innerHTML = "";

    // Tyhjennetään myös vanhat elementtiviittaukset
    stallElements.clear();

    kojupaikat.forEach(function (paikka) {

        const kojuDiv = document.createElement("div");
        kojuDiv.className = "koju";

        const title = document.createElement("h3");
        title.textContent = `Kojupaikka #${paikka.number}`;

        const name = document.createElement("p");
        name.textContent = "Kojun nimi: " +
            (paikka.varaus.stall_name || "Nimetön koju");

        kojuDiv.append(title, name);

        // Tallennetaan HTML-elementti kojun numerolla
        stallElements.set(paikka.id, kojuDiv);

        // Kun listan kojua painetaan, valitaan se kartalta
        kojuDiv.addEventListener("click", function () {
            selectStall(paikka.id, true);
        });

        list.appendChild(kojuDiv);

    });
}


function selectStall(id, moveMap) {

    // Poistetaan aikaisempi valinta.
    if (selectedStallId !== null) {

        const previousElement = stallElements.get(selectedStallId);

        if (previousElement) {
            previousElement.classList.remove("koju-highlight");
        }

        const previousStall = stalls.get(selectedStallId);

        if (previousStall) {
            previousStall.setStyle({
                color: "#3388ff",
                weight: 2,
                fillColor: "#3388ff",
                fillOpacity: 0.35
            });
        }
    }

    // Tallennetaan uuden kojupaikan tunniste.
    selectedStallId = id;

    const selectedElement = stallElements.get(id);
    const selectedStall = stalls.get(id);

    if (!selectedElement || !selectedStall) {
        return;
    }

    // Korostetaan sivupaneelin kojupaikka.
    selectedElement.classList.add("koju-highlight");

    // Korostetaan kartan suorakulmio.
    selectedStall.setStyle({
        color: "#ffcc00",
        weight: 4,
        fillColor: "#ffcc00",
        fillOpacity: 0.5
    });

    selectedStall.bringToFront();

    // Siirretään kartta valitun kojupaikan kohdalle.
    if (moveMap) {

        map.setView(
            selectedStall.getBounds().getCenter(),
            19,
            {
                animate: true
            }
        );

        selectedStall.openPopup();
    }

    // Vieritetään valittu kojupaikka näkyviin listassa.
    selectedElement.scrollIntoView({
        behavior: "smooth",
        block: "nearest"
    });
}



function createParkingAreas(parkit) {

    parkit.forEach(function (area) {

        const coordinates = area.coordinates.map(function (corner) {
            return [
                corner.lat,
                corner.lng
            ];
        });

        // Valitaan pysäköintialueen värit tyypin mukaan.
        let parkingStyle = {
            color: "#3388ff",
            fillColor: "#3388ff",
            fillOpacity: 0.25,
            weight: 2
        };

        if (area.type === "inva") {
            parkingStyle = {
                color: "#1769aa",
                fillColor: "#2878c8",
                fillOpacity: 0.25,
                weight: 2
            };
        } else if (area.type === "ei_sallittu") {
            parkingStyle = {
                color: "#c62828",
                fillColor: "#e53935",
                fillOpacity: 0.25,
                weight: 2
            };
        }

        const parkingArea = L.polygon(
            coordinates,
            parkingStyle
        ).addTo(map);

        // Pysäköinti kielletty: näytetään vain ilmoitus.
        if (area.type === "ei_sallittu") {

            const popupContent = document.createElement("strong");
            popupContent.textContent = "Pysäköinti kielletty";

            parkingArea.bindPopup(popupContent, {
                autoPan: false
            });

            return;
        }

        // Luodaan pysäköintialueen tiedot.
        const popupContent = document.createElement("div");

        const title = document.createElement("strong");
        title.textContent = area.name;

        const entrance = document.createElement("p");
        entrance.textContent =
            "Sisäänkäynti: " + (area.entrance || "Ei määritetty");

        const exit = document.createElement("p");
        exit.textContent =
            "Uloskäynti: " + (area.exit || "Ei määritetty");

        popupContent.append(title, entrance, exit);

        parkingArea.bindPopup(popupContent, {
            autoPan: false
        });

        // Lisätään invaparkin kuvake alueen keskelle.
        if (area.type === "inva") {

            const icon = L.marker(
                parkingArea.getBounds().getCenter(),
                {
                    icon: L.divIcon({
                        className: "parking-type-icon",
                        html: "<div>♿</div>",
                        iconSize: [32, 32],
                        iconAnchor: [16, 16]
                    }),
                    interactive: false
                }
            ).addTo(map);

        }

        // Piirretään tallennetut sisään- ja ulosajoreitit.
        piirraJulkinenAjosuunta(area);

    });

}

// Piirretään julkisen kartan sisään- ja ulosajoreitit.
function piirraJulkinenAjosuunta(area) {

    if (!area || !area.direction) {
        return;
    }

    function piirraReitti(reitti, vari) {

        if (
            !reitti ||
            !Array.isArray(reitti.points) ||
            reitti.points.length < 2
        ) {
            return;
        }

        const pisteet = reitti.points.map(function (piste) {
            return L.latLng(piste.lat, piste.lng);
        });

        // Piirretään reittiviiva.
        L.polyline(pisteet, {
            color: vari,
            weight: 5,
            opacity: 0.9
        }).addTo(map);

        // Lasketaan reitin kokonaispituus metreinä.
        const segmentit = [];
        let reitinPituus = 0;

        for (let i = 1; i < pisteet.length; i++) {

            const pituus = pisteet[i - 1].distanceTo(pisteet[i]);

            segmentit.push({
                alku: pisteet[i - 1],
                loppu: pisteet[i],
                pituus: pituus
            });

            reitinPituus += pituus;
        }

        // Lisätään noin yksi nuoli jokaista 30 metriä kohden.
        const nuolienMaara = Math.max(
            1,
            Math.floor(reitinPituus / 30)
        );

        // Sijoitetaan nuolet tasaisesti koko reitin varrelle.
        for (let i = 1; i <= nuolienMaara; i++) {

            const kohdeEtaisyys =
                reitinPituus * i / (nuolienMaara + 1);

            let kuljettuMatka = 0;

            for (const segmentti of segmentit) {

                if (
                    kuljettuMatka + segmentti.pituus >= kohdeEtaisyys
                ) {

                    const osuus =
                        (kohdeEtaisyys - kuljettuMatka) /
                        segmentti.pituus;

                    const nuolenPiste = L.latLng(
                        segmentti.alku.lat +
                            (segmentti.loppu.lat - segmentti.alku.lat) * osuus,

                        segmentti.alku.lng +
                            (segmentti.loppu.lng - segmentti.alku.lng) * osuus
                    );

                    const nuoli = luoAjosuunnanNuoli([
                        [segmentti.alku.lat, segmentti.alku.lng],
                        [nuolenPiste.lat, nuolenPiste.lng]
                    ]);

                    const nuolenHtml = nuoli.options.icon.options.html
                        .replace("#ffcc00", vari);

                    nuoli.setIcon(L.divIcon({
                        className: "ajosuunta-nuoli",
                        html: nuolenHtml,
                        iconSize: [48, 32],
                        iconAnchor: [24, 16]
                    }));

                    nuoli.addTo(map);

                    break;
                }

                kuljettuMatka += segmentti.pituus;
            }
        }
    }

    // Uusi tallennusmuoto.
    if (
        area.direction.entrance ||
        area.direction.exit
    ) {

        // Vihreä sisäänajo.
        piirraReitti(
            area.direction.entrance,
            "#16a34a"
        );

        // Punainen ulosajo.
        piirraReitti(
            area.direction.exit,
            "#dc2626"
        );

    } else if (Array.isArray(area.direction.points)) {

        // Vanhojen suunnitelmien yhteensopivuus.
        piirraReitti(
            area.direction,
            "#16a34a"
        );
    }
}

// Näytetään suunnitelman tekstimerkinnät julkisella kartalla.
function createTextAnnotations(annotations) {

    if (!Array.isArray(annotations)) {
        return;
    }

    annotations.forEach(function (annotation) {

        const textElement = document.createElement("div");

        textElement.textContent = annotation.teksti;

        const textMarker = L.marker(
            [annotation.lat, annotation.lng],
            {
                icon: L.divIcon({
                    className: "kartta-tekstimerkinta",
                    html: textElement,
                    iconSize: null
                }),
                interactive: false,
                keyboard: false
            }
        ).addTo(map);

    });
}

// Luo ajosuuntanuolen reitin päätepisteeseen.
function luoAjosuunnanNuoli(pisteet) {

    const edellinen = pisteet[pisteet.length - 2];
    const viimeinen = pisteet[pisteet.length - 1];

    const keskileveysaste = (edellinen[0] + viimeinen[0]) / 2;

    const deltaLat = viimeinen[0] - edellinen[0];

    const deltaLng =
        (viimeinen[1] - edellinen[1]) *
        Math.cos(keskileveysaste * Math.PI / 180);

    // Reitin suunta pohjoisesta myötäpäivään.
    const suunta = Math.atan2(deltaLng, deltaLat);

    // Muutetaan radiaanit asteiksi.
    const kulma = suunta * 180 / Math.PI;

    return L.marker(viimeinen, {
        icon: L.divIcon({
            className: "ajosuunta-nuoli",
            html: `
                <div style="
                    width: 48px;
                    height: 32px;
                    transform: rotate(${kulma - 90}deg);
                    transform-origin: center;
                ">
                    <svg viewBox="0 0 48 32"
                         width="48"
                         height="32"
                         xmlns="http://www.w3.org/2000/svg">
                        <path
                            d="M2 10 H29 V2 L47 16 L29 30 V22 H2 Z"
                            fill="#ffcc00"
                            stroke="#222222"
                            stroke-width="2.5"
                            stroke-linejoin="round"
                        />
                    </svg>
                </div>
            `,
            iconSize: [48, 32],
            iconAnchor: [24, 16]
        }),
        interactive: false
    });
}


function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, function (character) {
        const entities = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        };

        return entities[character];
    });
}

// Ladataan suunnitelma heti sivun avautuessa
loadPlan();

// Tarkistetaan uudet julkaisut 30 sekunnin välein
refreshInterval = setInterval(function () {
    loadPlan();
}, 30000);



const searchInput = document.getElementById("haku");

searchInput.addEventListener("input", function () {

    const searchValue = this.value.toLowerCase().trim();

    stallElements.forEach(function (element) {

        const searchText = element.textContent.toLowerCase();

        if (searchText.includes(searchValue)) {
            element.style.display = "";
        } else {
            element.style.display = "none";
        }

    });

});
