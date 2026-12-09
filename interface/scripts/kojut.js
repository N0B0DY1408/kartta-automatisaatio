function testaaKojupaikka() {

    const keskipiste = map.getCenter();

    const kulmat = laskeKojupaikanKulmat(keskipiste, 6, 6);

    const testialue = L.polygon(kulmat, {
        color: "#ff0000",
        weight: 4,
        fillColor: "#ff3333",
        fillOpacity: 0.45
    }).addTo(map);

    console.log("Kojupaikan kulmat:", kulmat);

    console.log(
        "Kartan rotaatio:",
        map.getBearing()
    );

    return testialue;
}

function luoKojupaikka(number, keskipiste, palautettuData = null) {

    // Käytetään tallennettuja kulmapisteitä, jos kojupaikka palautetaan.
    // Muussa tapauksessa luodaan uusi 3 x 3 metrin kojupaikka.
    const kulmat = palautettuData?.coordinates
        ? palautettuData.coordinates.map(function (piste) {
            return L.latLng(piste.lat, piste.lng);
        })
        : laskeKojupaikanKulmat(
            keskipiste,
            3,
            3
        );

    // Tarkistetaan, onko kojupaikalla aktiivinen varaus.
    const onVarattu =
        palautettuData?.varaus &&
        ["reserved", "paid"].includes(
            palautettuData.varaus.status
        );

    // Valitaan kojupaikan väri varaustilanteen mukaan.
    const kojupaikanVari = onVarattu
        ? "#dc2626"
        : "#3388ff";

    // Luodaan kojupaikan suorakulmio.
    const layer = L.polygon(kulmat, {
        color: kojupaikanVari,
        weight: 3,
        fillColor: kojupaikanVari,
        fillOpacity: 0.35
    });

    if (naytaKojutKartalla) {
        layer.addTo(map);
    }

    // Luodaan kojupaikan numeromerkintä kartalle.
    const numeroMerkki = L.marker(
        palautettuData?.center
            ? L.latLng(palautettuData.center.lat, palautettuData.center.lng)
            : L.latLng(keskipiste.lat, keskipiste.lng),
        {
            icon: L.divIcon({
                className: "koju-numero",
                html: `<div>${palautettuData?.alueTunnus || ""}</div>`,
                iconSize: [32, 32],
                iconAnchor: [16, 16]
            }),
            interactive: false
        }
    );

    if (naytaKojutKartalla) {
        numeroMerkki.addTo(map);
    }

    // Estetään yksittäisten kulmapisteiden muokkaaminen.
    // Siirtäminen ja kiertäminen otetaan käyttöön
    // myöhemmin erillisessä muokkausnäkymässä.
    if (layer.pm) {
        layer.pm.setOptions({
            allowRotation: true,
            allowEditing: true,
            draggable: true,
            hideMiddleMarkers: true,
            addVertexOn: null,
            removeVertexOn: "contextmenu"
        });
    }

    const paikkaData = {
        id: palautettuData?.id ?? crypto.randomUUID(),

        number: number,

        center: palautettuData?.center
            ? L.latLng(
                palautettuData.center.lat,
                palautettuData.center.lng
            )
            : L.latLng(keskipiste.lat, keskipiste.lng),

        width: palautettuData?.width ?? 3,
        height: palautettuData?.height ?? 3,
        rotation: palautettuData?.rotation ?? 0,

        layer: layer,
        numeroMerkki: numeroMerkki,
        coordinates: kulmat,

        alueId: palautettuData?.alueId ?? null,
        alueTunnus: palautettuData?.alueTunnus ?? null,
        alueNumero: palautettuData?.alueNumero ?? null,
        alueelleLisattyJarjestys: palautettuData?.alueelleLisattyJarjestys ?? null,

        status: palautettuData?.status ?? "available",

        varaus: palautettuData?.varaus ?? null
    };

    kojupaikat.set(number, paikkaData);

    // Luodaan kojupaikalle kortti sivupaneeliin.
    luoKojupaikanKortti(paikkaData);

    // Tunnistetaan kojupaikan alue ja päivitetään sen väri.
    paivitaKojupaikanAlue(paikkaData);

    // Kojupaikan valinta muokkausnäkymässä.
    layer.on("click", function (event) {
        valitseKojupaikka(paikkaData, event);
    });

    layer.on("pm:edit", function () {
        paivitaKoordinaatit(paikkaData, layer);
    });

    layer.on("pm:dragend", function () {

        // Päivitetään kojupaikan uusi keskipiste.
        paikkaData.center = L.latLngBounds(
            layer.getLatLngs()[0]
        ).getCenter();

        paivitaKoordinaatit(paikkaData, layer);

        // Päivitetään kojupaikan alue ja väri uuden sijainnin perusteella.
        paivitaKojupaikanAlue(paikkaData);

        // Päivitetään aluekohtaiset kojupaikkanumerot.
        paivitaAlueidenKojupaikkaNumerot();

        // Siirretään myös sivukahvat uuteen sijaintiin.
        const kahvat = kojupaikanKokokahvat.get(
            paikkaData.number
        );

        if (kahvat) {

            const sivupisteet = laskeKojupaikanSivukahvat(
                paikkaData
            );

            Object.entries(kahvat).forEach(function ([sivu, kahva]) {
                kahva.setLatLng(sivupisteet[sivu]);
            });
        }

        // Tallennetaan kojupaikan uusi sijainti ja alue.
        scheduleAutosave();

    });

    layer.on("pm:rotateend", function () {
        paivitaKoordinaatit(paikkaData, layer);
    });

    scheduleAutosave();

    console.log("Kojupaikka luotu:", paikkaData);

    return paikkaData;
}

function paivitaKoordinaatit(paikkaData, layer) {

    paikkaData.coordinates = layer.getLatLngs()[0].map(function (piste) {
        return L.latLng(piste.lat, piste.lng);
    });

    paikkaData.center = L.latLngBounds(
        paikkaData.coordinates
    ).getCenter();

    // Siirretään numeromerkintä kojupaikan uuteen keskipisteeseen.
    if (paikkaData.numeroMerkki) {
        paikkaData.numeroMerkki.setLatLng(paikkaData.center);
    }

}


function paivitaKojupaikanVaraustiedot(paikkaData) {

    // Päivitetään kojupaikan tila.
    const varausTila = paikkaData.varaus?.status;

    paikkaData.status = varausTila &&
        ["reserved", "paid"].includes(varausTila)
        ? varausTila
        : "available";

    // Päivitetään kartalla näkyvän kojupaikan väri.
    const vari = paikkaData.status === "available"
        ? "#3388ff"
        : "#dc2626";

    paikkaData.layer.setStyle({
        color: vari,
        fillColor: vari,
        weight: 3,
        fillOpacity: 0.35
    });

    // Päivitetään kojupaikan kortti.
    if (paikkaData.element) {
        const tila = paikkaData.element.querySelector(".kojuTila");
        const varausTiedot = paikkaData.element.querySelector(".kojuVarausTiedot");

        if (tila) {
            tila.textContent = paikkaData.status === "paid"
                ? "Tila: Maksettu"
                : paikkaData.status === "reserved"
                    ? "Tila: Varattu"
                    : "Tila: Vapaa";

            tila.className = "kojuTila " + (
                paikkaData.status === "paid"
                    ? "maksettu"
                    : paikkaData.status === "reserved"
                        ? "varattu"
                        : "vapaa"
            );
        }

        if (varausTiedot) {
            varausTiedot.replaceChildren();

            if (paikkaData.varaus) {
                const tiedot = [
                    ["Kojun nimi", paikkaData.varaus.stall_name],
                    ["Myyjä", paikkaData.varaus.seller_name],
                    ["Sähköposti", paikkaData.varaus.seller_email],
                    ["Puhelin", paikkaData.varaus.seller_phone]
                ];

                tiedot.forEach(function ([otsikko, arvo]) {
                    const p = document.createElement("p");
                    p.textContent = otsikko + ": " + (arvo || "-");
                    varausTiedot.appendChild(p);
                });
            }
        }
    }

    scheduleAutosave();
}


function valitseKojupaikka(paikkaData, event = null) {

    if (Number(kytkin.value) !== 0) return;

    // Estetään kartan oma klikkaustapahtuma.
    if (event?.originalEvent) {
        L.DomEvent.stopPropagation(event.originalEvent);
    }

    const edellinenValinta = valittuKojupaikka;

    // Poistetaan edellinen valinta.
    if (edellinenValinta) {

        edellinenValinta.layer.pm.disable();
        edellinenValinta.layer.pm.disableLayerDrag();

        paivitaKojupaikanAlue(edellinenValinta);

        const vanhatKahvat = kojupaikanKokokahvat.get(
            edellinenValinta.number
        );

        if (vanhatKahvat) {
            Object.values(vanhatKahvat).forEach(function (kahva) {
                map.removeLayer(kahva);
            });

            kojupaikanKokokahvat.delete(edellinenValinta.number);
        }
    }

    kojupaikanSiirtoKaynnissa = false;

    // Poistetaan korttien vanhat korostukset.
    document.querySelectorAll(".koju").forEach(function (kortti) {
        kortti.classList.remove("valittuKojupaikka");
    });

    // Asetetaan uusi valinta.
    valittuKojupaikka = paikkaData;

    paikkaData.element?.classList.add("valittuKojupaikka");

    // Luodaan kokokahvat.
    const kahvat = luoKojupaikanKokokahvat(paikkaData);

    Object.values(kahvat).forEach(function (kahva) {
        kahva.addTo(map);
    });

    // Sallitaan kojupaikan siirtäminen.
    if (paikkaData.layer.pm) {
        paikkaData.layer.pm.enableLayerDrag();
        kojupaikanSiirtoKaynnissa = true;
    }

    // Korostetaan kartalla valittu kojupaikka.
    paikkaData.layer.setStyle({
        color: "#ffcc00",
        weight: 4,
        fillColor: "#ffcc00",
        fillOpacity: 0.5
    });
}

function paivitaKojupaikanMitat(paikkaData) {

    const uusiLeveys = Number(muokkausKojuLeveys.value);
    const uusiKorkeus = Number(muokkausKojuKorkeus.value);

    // Tarkistetaan, että mitat ovat kelvollisia.
    if (
        !Number.isFinite(uusiLeveys) ||
        !Number.isFinite(uusiKorkeus) ||
        uusiLeveys < 0.5 ||
        uusiKorkeus < 0.5
    ) {
        return;
    }

    // Lasketaan nykyisen suorakulmion keskipiste.
    const keskipiste = paikkaData.center;

    // Lasketaan uudet kulmapisteet.
    const uudetKulmat = laskeKojupaikanKulmat(
        keskipiste,
        uusiLeveys,
        uusiKorkeus,
        paikkaData.rotation
    );

    // Päivitetään suorakulmio kartalla.
    paikkaData.layer.setLatLngs(uudetKulmat);

    // Päivitetään tallennetut tiedot.
    paikkaData.width = uusiLeveys;
    paikkaData.height = uusiKorkeus;
    paikkaData.coordinates = uudetKulmat;

    // Päivitetään myös sivukahvojen sijainnit.
    const kahvat = kojupaikanKokokahvat.get(
        paikkaData.number
    );

    if (kahvat) {

        const sivupisteet = laskeKojupaikanSivukahvat(
            paikkaData
        );

        Object.entries(kahvat).forEach(function ([sivu, kahva]) {
            kahva.setLatLng(sivupisteet[sivu]);
        });
    }

    scheduleAutosave();

}

muokkausKojuLeveys.addEventListener("change", function () {

    if (!valittuKojupaikka) return;

    paivitaKojupaikanMitat(valittuKojupaikka);

});

muokkausKojuKorkeus.addEventListener("change", function () {

    if (!valittuKojupaikka) return;

    paivitaKojupaikanMitat(valittuKojupaikka);

});

muokkausKojuRotaatiokulma.addEventListener("change", function () {

    if (!valittuKojupaikka) return;

    const uusiRotaatiokulma = Number(
        muokkausKojuRotaatiokulma.value
    );

    if (!Number.isFinite(uusiRotaatiokulma)) {
        return;
    }

    const paikkaData = valittuKojupaikka;

    // Tallennetaan uusi kiertokulma.
    paikkaData.rotation = uusiRotaatiokulma;

    // Säilytetään nykyinen keskipiste.
    const keskipiste = paikkaData.center;

    // Lasketaan uudet kulmat.
    const uudetKulmat = laskeKojupaikanKulmat(
        keskipiste,
        paikkaData.width,
        paikkaData.height,
        paikkaData.rotation
    );

    // Päivitetään suorakulmio.
    paikkaData.layer.setLatLngs(uudetKulmat);

    paikkaData.coordinates = uudetKulmat;

    // Päivitetään myös sivukahvojen sijainnit.
    const kahvat = kojupaikanKokokahvat.get(
        paikkaData.number
    );

    if (kahvat) {

        const sivupisteet = laskeKojupaikanSivukahvat(
            paikkaData
        );

        Object.entries(kahvat).forEach(function ([sivu, kahva]) {
            kahva.setLatLng(sivupisteet[sivu]);
        });
    }

    scheduleAutosave();

});

function luoKojupaikanKortti(paikkaData) {

    const paikkaDiv = document.createElement("div");
    paikkaDiv.className = "koju";
    paikkaDiv.dataset.number = paikkaData.number;

    const numeroDisplay = document.createElement("h3");
    numeroDisplay.textContent = `Kojupaikka #${paikkaData.number}`;

    const alueNumeroDisplay = document.createElement("p");
    alueNumeroDisplay.textContent = "Alueen numero: -";

    const tilaDisplay = document.createElement("p");

    const varausTila = paikkaData.varaus?.status;

    if (varausTila === "paid") {
        tilaDisplay.textContent = "Tila: Maksettu";
        tilaDisplay.className = "kojuTila maksettu";
    } else if (varausTila === "reserved") {
        tilaDisplay.textContent = "Tila: Varattu";
        tilaDisplay.className = "kojuTila varattu";
    } else {
        tilaDisplay.textContent = "Tila: Vapaa";
        tilaDisplay.className = "kojuTila vapaa";
    }

    // Varauksen ja myyjän tiedot.
    const varausTiedotDisplay = document.createElement("div");
    varausTiedotDisplay.className = "kojuVarausTiedot";

    if (paikkaData.varaus) {

        const varaus = paikkaData.varaus;

        const kojunNimi = document.createElement("p");
        kojunNimi.textContent =
            "Kojun nimi: " + (varaus.stall_name || "-");

        const myyjanNimi = document.createElement("p");
        myyjanNimi.textContent =
            "Myyjä: " + (varaus.seller_name || "-");

        const myyjanEmail = document.createElement("p");
        myyjanEmail.textContent =
            "Sähköposti: " + (varaus.seller_email || "-");

        const myyjanPuhelin = document.createElement("p");
        myyjanPuhelin.textContent =
            "Puhelin: " + (varaus.seller_phone || "-");

        varausTiedotDisplay.append(
            kojunNimi,
            myyjanNimi,
            myyjanEmail,
            myyjanPuhelin
        );
    }

    paikkaData.element = paikkaDiv;
    paikkaData.alueNumeroDisplay = alueNumeroDisplay;
    paikkaData.tilaDisplay = tilaDisplay;

    // Muokkauspainike.
    const muokkaaButton = document.createElement("button");
    muokkaaButton.textContent = "Muokkaa";
    muokkaaButton.className = "kojuMuokkaaButton";

    muokkaaButton.addEventListener("click", function (event) {

        console.log("Muokkaa-painiketta painettiin", paikkaData);

        event.stopPropagation();

        valitseKojupaikka(paikkaData);

        console.log("Myyntipaikan valinta onnistui");

        document.getElementById("kojupaikkaMuokkausSisalto").style.display = "block";

        valitunKojupaikanTiedot.style.display = "block";

        console.log("Muokkausnäkymän avaaminen onnistui");

        muokkausKojuNumero.textContent = paikkaData.number;
        muokkausKojuLeveys.value = paikkaData.width;
        muokkausKojuKorkeus.value = paikkaData.height;
        muokkausKojuRotaatiokulma.value = paikkaData.rotation;

        console.log("Muokkauskentät asetettu:", {
            number: paikkaData.number,
            width: paikkaData.width,
            height: paikkaData.height,
            rotation: paikkaData.rotation
        });

        // Näytetään varauksen poistopainike vain varatulle kojupaikalle.
        const varausButton = document.getElementById(
            "poistaKojunVarausButton"
        );

        varausButton.style.display =
            paikkaData.varaus &&
            ["reserved", "paid"].includes(paikkaData.varaus.status)
                ? "block"
                : "none";

        console.log("Varauspainikkeen käsittely valmis");

                // Näytetään uuden varauksen lomake vain vapaalle myyntipaikalle.
                const uusiVarausLomake = document.getElementById(
                    "uusiVarausLomake"
                );

                uusiVarausLomake.style.display =
                    !paikkaData.varaus ||
                    !["reserved", "paid"].includes(paikkaData.varaus.status)
                        ? "block"
                        : "none";

        let elementti = document.getElementById("valitunKojupaikanTiedot");

        while (elementti) {
            const tyyli = getComputedStyle(elementti);
            const koko = elementti.getBoundingClientRect();

            console.log(elementti.id || elementti.tagName, {
                display: tyyli.display,
                width: koko.width,
                height: koko.height,
                overflow: tyyli.overflow
            });

            elementti = elementti.parentElement;
        }

    });

    // Poistopainike.
    const poistaButton = document.createElement("button");
    poistaButton.textContent = "Poista";

    paikkaDiv.append(
        numeroDisplay,
        alueNumeroDisplay,
        tilaDisplay,
        varausTiedotDisplay,
        muokkaaButton,
        poistaButton
    );
    
    // Kortin klikkaaminen valitsee kojupaikan kartalta.
    paikkaDiv.addEventListener("click", function (event) {

        // Painikkeiden klikkaukset käsitellään erikseen.
        if (event.target.closest("button")) return;

        valitseKojupaikka(paikkaData);

    });

    // Sijoitetaan kortti oikeaan alueeseen.
    siirraKojupaikkaOikeaanRyhmään(paikkaData);

    // Kortin hover korostaa kartalla olevaa paikkaa.
    paikkaDiv.addEventListener("mouseenter", function () {
        paikkaData.layer.openPopup();
    });

    paikkaDiv.addEventListener("mouseleave", function () {
        paikkaData.layer.closePopup();
    });

    // Poistetaan kojupaikka.
    poistaButton.addEventListener("click", function () {

        map.removeLayer(paikkaData.layer);
        paikkaDiv.remove();

        const kahvat = kojupaikanKokokahvat.get(
            paikkaData.number
        );

        if (kahvat) {
            Object.values(kahvat).forEach(function (kahva) {
                map.removeLayer(kahva);
            });

            kojupaikanKokokahvat.delete(paikkaData.number);
        }

        if (valittuKojupaikka === paikkaData) {
            valittuKojupaikka = null;
            valitunKojupaikanTiedot.style.display = "none";
        }

        kojupaikat.delete(paikkaData.number);

        paivitaAlueidenKojupaikkaMaarat();
        paivitaAlueidenKojupaikkaNumerot();

        scheduleAutosave();

        console.log(
            "Muokkausnäkymän lopullinen display:",
            document.getElementById("valitunKojupaikanTiedot").style.display,
            "Näkyykö näkymä:",
            document.getElementById("valitunKojupaikanTiedot").getBoundingClientRect()
        );
    });

}


// TALLENNETAAN UUSI VARAUS
document.getElementById("tallennaUusiVarausButton")
.addEventListener("click", async function () {

    if (!valittuKojupaikka) {
        alert("Valitse ensin myyntipaikka.");
        return;
    }

    const paikkaData = valittuKojupaikka;

    // Estetään jo varatun myyntipaikan varaaminen uudelleen.
    if (
        paikkaData.varaus &&
        ["reserved", "paid"].includes(paikkaData.varaus.status)
    ) {
        alert("Tämä myyntipaikka on jo varattu.");
        return;
    }

    const stallName = document.getElementById(
        "varausMyyntipaikanNimi"
    ).value.trim();

    const sellerName = document.getElementById(
        "varausMyyjanNimi"
    ).value.trim();

    const sellerEmail = document.getElementById(
        "varausMyyjanSahkoposti"
    ).value.trim();

    const sellerPhone = document.getElementById(
        "varausMyyjanPuhelin"
    ).value.trim();

    if (!stallName || !sellerName) {
        alert("Täytä myyntipaikan nimi ja myyjän nimi.");
        return;
    }

    if (!sellerEmail && !sellerPhone) {
        alert("Anna vähintään sähköpostiosoite tai puhelinnumero.");
        return;
    }

    if (
        sellerEmail &&
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(sellerEmail)
    ) {
        alert("Tarkista sähköpostiosoitteen muoto.");
        return;
    }

    const button = this;
    button.disabled = true;

    try {

        const result = await window.planStorage.createAdminReservation({
            stallId: paikkaData.id,
            stallNumber: paikkaData.number,
            stallName: stallName,
            sellerName: sellerName,
            sellerEmail: sellerEmail,
            sellerPhone: sellerPhone
        });

        if (!result || result.success !== true) {
            throw new Error(
                result?.error || "Varausta ei voitu tallentaa."
            );
        }

        // Päivitetään varaus paikalliseen suunnitelmaan.
        paikkaData.varaus = {
            id: result.reservationId,
            stall_id: paikkaData.id,
            stall_number: paikkaData.number,
            stall_name: stallName,
            seller_name: sellerName,
            seller_email: sellerEmail || null,
            seller_phone: sellerPhone || null,
            status: "reserved"
        };

        paivitaKojupaikanVaraustiedot(paikkaData);

        // Piilotetaan lomake ja tyhjennetään kentät.
        document.getElementById("uusiVarausLomake").style.display = "none";

        document.getElementById("varausMyyntipaikanNimi").value = "";
        document.getElementById("varausMyyjanNimi").value = "";
        document.getElementById("varausMyyjanSahkoposti").value = "";
        document.getElementById("varausMyyjanPuhelin").value = "";

        document.getElementById("poistaKojunVarausButton").style.display = "block";

        alert("Varaus tallennettiin onnistuneesti.");

    } catch (error) {

        console.error("Varauksen tallentaminen epäonnistui:", error);

        alert(
            error.message || "Varauksen tallentaminen epäonnistui."
        );

    } finally {

        button.disabled = false;
    }
});


// Poistetaan valitun kojupaikan varaus.
document.getElementById("poistaKojunVarausButton")
.addEventListener("click", async function () {

    if (!valittuKojupaikka) return;

    const paikkaData = valittuKojupaikka;

    if (!paikkaData.varaus) return;

    // Tarkistetaan varauksen yksilöllinen tunniste.
    const reservationId = paikkaData.varaus.id;

    if (!reservationId) {
        alert(
            "Varauksen tunnistetta ei löytynyt. " +
            "Päivitä varaukset ja yritä uudelleen."
        );
        return;
    }

    const vahvistus = confirm(
        "Haluatko varmasti poistaa myyntipaikan #" +
        paikkaData.number +
        " varauksen?"
    );

    if (!vahvistus) return;

    const poistoPainike = this;

    // Estetään usean poistopyynnön lähettäminen.
    poistoPainike.disabled = true;

    try {

        // Poistetaan varaus ensin palvelimelta.
        const result = await window.planStorage.deleteAdminReservation(
            reservationId
        );

        if (!result || !result.success) {
            throw new Error("Palvelin ei vahvistanut varauksen poistamista.");
        }

        // Poistetaan varauksen tiedot paikallisesti.
        paikkaData.varaus = null;

        // Palautetaan myyntipaikka vapaaksi.
        paikkaData.status = "available";

        // Päivitetään kortti, kartan väri ja tallennus.
        paivitaKojupaikanVaraustiedot(paikkaData);

        // Piilotetaan varauksen poistopainike.
        poistoPainike.style.display = "none";

        console.log(
            "Varaus poistettu palvelimelta:",
            paikkaData.number
        );

        alert("Varaus poistettiin onnistuneesti.");

    } catch (error) {

        console.error(
            "Varauksen poistaminen epäonnistui:",
            error
        );

        alert(
            "Varauksen poistaminen epäonnistui.\n\n" +
            (error.message || "Yritä myöhemmin uudelleen.")
        );

    } finally {

        poistoPainike.disabled = false;
    }
});


// Kojupaikkojen lisäämistilan hallinta.
const lisaaKojupaikkaButton = document.getElementById(
    "lisaaKojupaikkaButton"
);

const kojuLisaysTila = document.getElementById(
    "kojuLisaysTila"
);

lisaaKojupaikkaButton.addEventListener("click", function () {

    // Varmistetaan, että ollaan kojut-näkymässä.
    if (Number(kytkin.value) !== 0) return;

    if (window.kojuPlacementMode) {

        // Lopetetaan lisääminen.
        window.kojuPlacementMode = false;

        lisaaKojupaikkaButton.textContent = "+ Lisää kojupaikka";
        kojuLisaysTila.style.display = "none";

        console.log("Kojupaikkojen lisääminen lopetettu.");

    } else {

        // Käynnistetään lisääminen.
        window.kojuPlacementMode = true;

        lisaaKojupaikkaButton.textContent = "Lopeta lisääminen";
        kojuLisaysTila.style.display = "inline";

        console.log(
            "Kojupaikkojen lisääminen käynnissä. Klikkaa karttaa."
        );
    }
});