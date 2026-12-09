// Parkkialueen ajosuunnan määrittäminen.
let aktiivinenAjosuuntaParkki = null;
let ajosuunnanVaihe = null;
let ajosuunnanPisteet = [];
let ajosuunnanVaiheReitti = null;

function luoparkki(number, name, entrance, exit, layer = null, corners = null, type = "tavallinen") {

    const parkingStyle = {
        color: "#3388ff",
        fillColor: "#3388ff",
        fillOpacity: 0.25,
        weight: 2
    };

    // Parkkityypin mukaiset värit.
    if (type === "inva") {
        parkingStyle.color = "#1769aa";
        parkingStyle.fillColor = "#2878c8";
    }
    else if (type === "ei_sallittu") {
        parkingStyle.color = "#c62828";
        parkingStyle.fillColor = "#e53935";
    }

    if (!layer) {
        layer = L.polygon(corners, parkingStyle);
    } else {
        layer.setStyle(parkingStyle);
    }

    // Parkkityypin kuvake.
    let parkingIcon = null;

    const iconContent =
        type === "inva" ? "♿" :
        type === "ei_sallittu" ? "✕" :
        type === "tavallinen" ? "P" :
        null;

    if (iconContent) {
        parkingIcon = L.marker(layer.getBounds().getCenter(), {
            icon: L.divIcon({
                className: "parking-type-icon",
                html: `<div>${iconContent}</div>`,
                iconSize: [32, 32],
                iconAnchor: [16, 16]
            }),
            interactive: false
        });
    }

    if (naytaParkitKartalla) {
        layer.addTo(map);

        if (parkingIcon) {
            parkingIcon.addTo(map);
        }
    } else {
        map.removeLayer(layer);

        if (parkingIcon) {
            map.removeLayer(parkingIcon);
        }
    }

    if (layer.pm) {
        layer.pm.setOptions({
            allowRotation: true,
            allowEditing: true,
            draggable: true,

            // Näytetään polygonin keskellä olevat lisäyspisteet.
            hideMiddleMarkers: false,

            // Uusi kulmapiste lisätään reunaa klikkaamalla.
            addVertexOn: "click",

            // Kulmapisteen voi poistaa hiiren oikealla painikkeella.
            removeVertexOn: "contextmenu"
        });
    }

    const areaData = {
        number: number,
        name: name,
        entrance: entrance || "",
        exit: exit || "",
        type: type,
        direction: null,
        directionLayer: null,
        layer: layer,
        icon: parkingIcon,
        element: null,
    };

    parkit.set(number, areaData);

    const popupContent = document.createElement("div");

    const popupTitle = document.createElement("strong");
    const popupEntrance = document.createElement("p");
    const popupExit = document.createElement("p");

    function updatePopup() {
        popupTitle.textContent = areaData.name;

        popupEntrance.textContent =
            `Sisäänkäynti: ${areaData.entrance || "Ei määritetty"}`;

        popupExit.textContent =
            `Uloskäynti: ${areaData.exit || "Ei määritetty"}`;

    }

    updatePopup();

    popupContent.append(
        popupTitle,
        popupEntrance,
        popupExit
    );

    areaData.popupContent = popupContent;

    layer.bindPopup(popupContent);

    // Päivitetään kuvakkeen sijainti parkkialueen mukaan.
    function paivitaParkinKuvake() {
        if (parkingIcon) {
            parkingIcon.setLatLng(layer.getBounds().getCenter());
        }
    }

    // Kun parkkialuetta muokataan, siirretään kuvake keskelle.
    layer.on("pm:edit", paivitaParkinKuvake);

    // Kun parkkialuetta siirretään, siirretään myös kuvake.
    layer.on("pm:dragend", paivitaParkinKuvake);

    // Kun parkkialuetta kierretään, päivitetään kuvakkeen sijainti.
    layer.on("pm:rotateend", paivitaParkinKuvake);

    // Autosave when the parking area is edited
    layer.on("pm:edit", function () {
        scheduleAutosave();
    });

    // Autosave when the parking area is moved
    layer.on("pm:dragend", function () {
        scheduleAutosave();
    });

    // Autosave when the parking area is rotated
    layer.on("pm:rotateend", function () {
        scheduleAutosave();
    });

    const areaDiv = document.createElement("div");
    areaDiv.className = "parkit";

    areaData.element = areaDiv;

    const title = document.createElement("h3");
    const entranceText = document.createElement("p");
    const exitText = document.createElement("p");

    function updateCard() {
        title.textContent = areaData.name;

        entranceText.textContent =
            `Sisäänkäynti: ${areaData.entrance || "Ei määritetty"}`;

        exitText.textContent =
            `Uloskäynti: ${areaData.exit || "Ei määritetty"}`;
    }

    updateCard();

    const editButton = document.createElement("button");
    editButton.textContent = "Muokkaa";

    editButton.addEventListener("click", function () {

        const nameInput = document.createElement("input");
        nameInput.value = areaData.name;
        nameInput.placeholder = "Alueen nimi";

        const entranceInput = document.createElement("input");
        entranceInput.value = areaData.entrance;
        entranceInput.placeholder = "Sisäänkäynti";

        const exitInput = document.createElement("input");
        exitInput.value = areaData.exit;
        exitInput.placeholder = "Uloskäynti";

        const saveButton = document.createElement("button");
        saveButton.textContent = "Tallenna";

        const cancelButton = document.createElement("button");
        cancelButton.textContent = "Peruuta";

        const editControls = document.createElement("div");
        editControls.append(saveButton, cancelButton);

        title.replaceWith(nameInput);
        entranceText.replaceWith(entranceInput);
        exitText.replaceWith(exitInput);

        editButton.hidden = true;

        function finishEditing() {
            nameInput.replaceWith(title);
            entranceInput.replaceWith(entranceText);
            exitInput.replaceWith(exitText);

            editControls.remove();
            editButton.hidden = false;
        }

        saveButton.addEventListener("click", function () {

            areaData.name =
                nameInput.value.trim() || areaData.name;

            areaData.entrance =
                entranceInput.value.trim();

            areaData.exit =
                exitInput.value.trim();

            updateCard();
            updatePopup();

            finishEditing();

            scheduleAutosave();
        });

        cancelButton.addEventListener("click", finishEditing);

        exitInput.after(editControls);
        nameInput.focus();
    });

    const directionButton = document.createElement("button");
    directionButton.textContent = "Määritä ajosuunta";

    directionButton.addEventListener("click", function () {

        // Päätetään parhaillaan piirrettävä reitti.
        if (
            aktiivinenAjosuuntaParkki === areaData &&
            ajosuunnanVaihe === "piirto"
        ) {

            if (ajosuunnanPisteet.length < 2) {
                alert("Lisää reitille vähintään kaksi pistettä.");
                return;
            }

            // Muodostetaan tallennettava reitti.
            const uusiReitti = {
                points: ajosuunnanPisteet.map(function (piste) {
                    return {
                        lat: piste.lat,
                        lng: piste.lng
                    };
                })
            };

            // Tallennetaan ensin sisäänajoreitti.
            if (ajosuunnanVaiheReitti === "sisaan") {

                areaData.direction = areaData.direction || {};
                areaData.direction.entrance = uusiReitti;

                ajosuunnanVaiheReitti = "ulos";

                ajosuunnanPisteet = [];

                if (areaData.directionLayer) {
                    map.removeLayer(areaData.directionLayer);
                    areaData.directionLayer = null;
                }

                directionButton.textContent = "Valmis";

                alert(
                    "Sisäänajoreitti tallennettu!\n\n" +
                    "Merkitse nyt ulosajoreitti kartalle ja paina Valmis."
                );

                return;
            }

            // Tallennetaan ulosajoreitti.
            if (ajosuunnanVaiheReitti === "ulos") {

                areaData.direction = areaData.direction || {};
                areaData.direction.exit = uusiReitti;
            }

            // Lopetetaan piirtotila.
            aktiivinenAjosuuntaParkki = null;
            ajosuunnanVaihe = null;
            ajosuunnanVaiheReitti = null;
            ajosuunnanPisteet = [];

            areaData.layer.bindPopup(areaData.popupContent);

            directionButton.textContent = "Määritä ajosuunta";

            // Piirretään molemmat tallennetut reitit.
            piirraParkinAjosuunta(areaData);

            scheduleAutosave();

            alert("Sisään- ja ulosajoreitit tallennettu!");

            return;
        }

        // Aloitetaan sisäänajoreitin piirtäminen.
        aktiivinenAjosuuntaParkki = areaData;
        ajosuunnanVaihe = "piirto";
        ajosuunnanVaiheReitti = "sisaan";
        ajosuunnanPisteet = [];

        if (areaData.directionLayer) {
            map.removeLayer(areaData.directionLayer);
            areaData.directionLayer = null;
        }

        areaData.layer.closePopup();
        areaData.layer.unbindPopup();

        directionButton.textContent = "Valmis";

        alert(
            "Merkitse ensin sisäänajoreitti kartalle.\n\n" +
            "Kun reitti on valmis, paina Valmis."
        );

    });



    const deleteButton = document.createElement("button");
    deleteButton.textContent = "Poista alue";

    deleteButton.addEventListener("click", function () {

        map.removeLayer(layer);
        areaDiv.remove();

        parkit.delete(number);

        scheduleAutosave();
    });

    areaDiv.append(
        title,
        entranceText,
        exitText,
        editButton,
        directionButton,
        deleteButton
    );

    parkingSection.appendChild(areaDiv);

    areaDiv.addEventListener("mouseenter", function () {
        layer.openPopup();
    });

    areaDiv.addEventListener("mouseleave", function () {
        layer.closePopup();
    });

    console.log("Pysäköintialue lisätty:", areaData);

    return areaData;
}

// Pysäköintialueiden lisäämispainikkeet.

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

    // SVG-nuoli osoittaa oletuksena oikealle.
    const kulma = suunta - Math.PI / 2;

    return L.marker(viimeinen, {
        rotation: kulma,
        rotateWithView: true,
        icon: L.divIcon({
            className: "ajosuunta-nuoli",
            html: `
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
            `,
            iconSize: [48, 32],
            iconAnchor: [24, 16]
        }),
        interactive: false
    });
}

function kaynnistaParkinPiirtaminen(tyyppi) {

    // Varmistetaan, että ollaan Parkit-näkymässä.
    if (Number(kytkin.value) !== 1) return;

    // Lopetetaan mahdollinen aikaisempi piirtotila.
    map.pm.disableDraw();

    // Asetetaan piirrettävän parkin tyyppi.
    aktiivinenParkkiTyyppi = tyyppi;

    // Käynnistetään suorakulmion piirtäminen.
    map.pm.enableDraw("Rectangle", {
        snappable: true,
        continueDrawing: false
    });

    console.log("Parkin piirtäminen käynnissä:", tyyppi);
}


// Tavallinen parkki.
document.getElementById("lisaaHenkiloparkkiButton")
    .addEventListener("click", function () {
        kaynnistaParkinPiirtaminen("tavallinen");
    });


// Invaparkki.
document.getElementById("lisaaInvaparkkiButton")
    .addEventListener("click", function () {
        kaynnistaParkinPiirtaminen("inva");
    });


// Ei sallittu parkki.
document.getElementById("lisaaEiSallittuParkkiButton")
    .addEventListener("click", function () {
        kaynnistaParkinPiirtaminen("ei_sallittu");
    });

// Parkkialueen ajosuunnan reitin piirtäminen kartalta.

map.on("click", function (event) {

    if (!aktiivinenAjosuuntaParkki || ajosuunnanVaihe !== "piirto") {
        return;
    }

    // Lisätään uusi piste reitille.
    ajosuunnanPisteet.push({
        lat: event.latlng.lat,
        lng: event.latlng.lng
    });

    const pisteet = ajosuunnanPisteet.map(function (piste) {
        return [piste.lat, piste.lng];
    });

    const vari = ajosuunnanVaiheReitti === "sisaan"
        ? "#16a34a"
        : "#dc2626";

    // Poistetaan edellinen esikatselu.
    if (aktiivinenAjosuuntaParkki.directionLayer) {
        map.removeLayer(
            aktiivinenAjosuuntaParkki.directionLayer
        );
    }

    const reittiLayer = L.layerGroup();

    // Piirretään reittiviiva, kun pisteitä on vähintään kaksi.
    if (pisteet.length >= 2) {

        L.polyline(pisteet, {
            color: vari,
            weight: 5,
            opacity: 0.9
        }).addTo(reittiLayer);

        // Lisätään useita nuolia reitin varrelle.
        const nuolienMaara = Math.min(
            pisteet.length - 1,
            Math.max(1, Math.floor(pisteet.length / 2))
        );

        for (let i = 1; i <= nuolienMaara; i++) {

            const indeksi = Math.round(
                i * (pisteet.length - 1) / nuolienMaara
            );

            const nuoli = luoAjosuunnanNuoli(
                pisteet.slice(0, indeksi + 1)
            );

            const nuolenHtml = nuoli.options.icon.options.html
                .replace("#ffcc00", vari);

            nuoli.setIcon(L.divIcon({
                className: "ajosuunta-nuoli",
                html: nuolenHtml,
                iconSize: [48, 32],
                iconAnchor: [24, 16]
            }));

            nuoli.addTo(reittiLayer);
        }
    }

    reittiLayer.addTo(map);

    aktiivinenAjosuuntaParkki.directionLayer = reittiLayer;

    console.log(
        "Ajosuunnan reittipisteet:",
        ajosuunnanPisteet
    );
});
