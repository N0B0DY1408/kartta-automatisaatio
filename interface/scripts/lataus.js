function clearCurrentPlan() {

    // Poistetaan vanhat tekstimerkinnät kartalta.
    tekstimerkinnat.forEach(function (merkinta) {
        if (merkinta.layer) {
            map.removeLayer(merkinta.layer);
        }
    });

    tekstimerkinnat = [];

    for (const area of parkit.values()) {
        map.removeLayer(area.layer);
        area.element.remove();
    }

    // Poistetaan fyysiset kojupaikat ja niiden kokokahvat.
    for (const paikka of kojupaikat.values()) {

        map.removeLayer(paikka.layer);

        // Poistetaan myös kojupaikan kirjainmerkintä.
        if (paikka.numeroMerkki) {
            map.removeLayer(paikka.numeroMerkki);
        }

        if (paikka.element) {
            paikka.element.remove();
        }

        const kahvat = kojupaikanKokokahvat.get(paikka.number);

        if (kahvat) {
            Object.values(kahvat).forEach(function (kahva) {
                map.removeLayer(kahva);
            });

            kojupaikanKokokahvat.delete(paikka.number);
        }
    }

    // Nollataan kojupaikan valinta ja muokkausnäkymä.
    valittuKojupaikka = null;
    valitunKojupaikanTiedot.style.display = "none";

    alueet.forEach(function (area) {
        map.removeLayer(area.layer);

        if (area.element) {
            area.element.remove();
        }
    });

    alueet.clear();

    document.getElementById("kojuAlueRyhmaContainer").innerHTML = "";
    document.getElementById("alueLista").innerHTML = "";

    kojupaikat.clear();
    parkit.clear();

    kojupaikkaMaara = 1;
    parkingCounter = 1;
}

// Palauttaa tallennetut tekstimerkinnät kartalle.
// Palauttaa tallennetut tekstimerkinnät kartalle.
function palautaTekstimerkinnat(merkinnat) {

    if (!Array.isArray(merkinnat)) {
        return;
    }

    merkinnat.forEach(function (merkinta) {

        const sijainti = L.latLng(
            merkinta.lat,
            merkinta.lng
        );

        const palautettuMerkinta = {
            id: merkinta.id,
            teksti: merkinta.teksti,
            lat: merkinta.lat,
            lng: merkinta.lng
        };

        const tekstielementti = luoTekstimerkinnanElementti(
            palautettuMerkinta
        );

        const tekstikerros = L.marker(sijainti, {
            icon: L.divIcon({
                className: "kartta-tekstimerkinta",
                html: tekstielementti,
                iconSize: null
            }),
            draggable: true
        }).addTo(map);

        palautettuMerkinta.layer = tekstikerros;

        // Kaksoisklikkaamalla avataan tekstin muokkaus.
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

            const uusiSijainti = tekstikerros.getLatLng();

            palautettuMerkinta.lat = uusiSijainti.lat;
            palautettuMerkinta.lng = uusiSijainti.lng;

        });

        tekstimerkinnat.push(palautettuMerkinta);

    });
}

async function restorePlanFromDatabase(planName = currentPlanName) {

    autosavePaused = true;

    try {

        // Pysäytetään odottava automaattitallennuksen ajastin
        clearTimeout(autosaveTimer);
        autosaveTimer = null;

        // Odotetaan mahdollisen tallennuksen valmistumista
        if (autosaveInProgress) {
            await autosaveInProgress;
        }

        // Tallennetaan vielä mahdolliset odottavat muutokset
        if (autosavePending) {
            await savePendingChanges();
        }

        // Haetaan nimellä valittu suunnitelma
        const planData = await loadPlan(planName);

        if (!planData) {
            console.log("Suunnitelmaa ei löytynyt:", planName);
            return false;
        }

        // Tarkistetaan suunnitelman perustiedot ennen kartan tyhjentämistä
        if (
            planData.version !== 1 ||
            !Array.isArray(planData.kojupaikat) ||
            !Array.isArray(planData.parkit) ||
            !planData.map ||
            !planData.map.center ||
            typeof planData.map.zoom !== "number"
        ) {
            throw new Error("Suunnitelman tiedot ovat virheellisessä muodossa.");
        }

        // Haetaan ajantasaiset varaukset Cloudflare Workerilta.
        let publishedReservations = [];

        try {

            const reservationResult =
                await window.planStorage.getPublishedReservations();

            if (
                !reservationResult ||
                reservationResult.success !== true ||
                !Array.isArray(reservationResult.reservations)
            ) {
                throw new Error("Varauslistan vastauksessa oli virhe.");
            }

            publishedReservations = reservationResult.reservations;

            console.log(
                "Ajantasaiset varaukset haettu:",
                publishedReservations.length
            );

        } catch (error) {

            console.warn(
                "Varausten automaattinen päivitys epäonnistui. Käytetään paikallisia tietoja:",
                error
            );
        }

        // Tyhjennetään vanha kartta vasta onnistuneen tarkistuksen jälkeen
        clearCurrentPlan();

        // Asetetaan valittu suunnitelma aktiiviseksi
        currentPlanName = planData.name || planName;
        currentPlanId = planData.id || crypto.randomUUID();

        localStorage.setItem("viimeksiAktiivinenSuunnitelma", currentPlanName);


        // Palautetaan pysäköintialueet
        planData.parkit.forEach(function (area) {

            const corners = area.coordinates.map(function (corner) {
                return L.latLng(corner.lat, corner.lng);
            });

            luoparkki(
                area.number,
                area.name,
                area.entrance,
                area.exit,
                null,
                corners,
                area.type || "tavallinen"
            );

            // Palautetaan tallennettu ajosuunta.
            const tallennettuParkki = parkit.get(area.number);

            if (tallennettuParkki) {
                tallennettuParkki.direction = area.direction || null;
            }

            if (tallennettuParkki && tallennettuParkki.direction) {
                piirraParkinAjosuunta(tallennettuParkki);
            }

        });

        // Palautetaan suunnitelman alueet
        if (Array.isArray(planData.alueet)) {

            planData.alueet.forEach(function (area) {

                const koordinaatit = area.koordinaatit.map(function (point) {
                    return L.latLng(point.lat, point.lng);
                });

                luoAlue(
                    area.id,
                    area.kirjain,
                    area.vari,
                    koordinaatit
                );
            });
        }

        // Palautetaan fyysiset kojupaikat kartalle.
        if (Array.isArray(planData.kojupaikat)) {

            planData.kojupaikat.forEach(function (paikka) {

                const keskipiste = L.latLng(
                    paikka.center.lat,
                    paikka.center.lng
                );

                // Etsitään myyntipaikan ajantasainen varaus.
                const varaus = publishedReservations.find(function (item) {
                    return item.stall_id === paikka.id;
                });

                // Yhdistetään ajantasainen varaus paikallisiin tietoihin.
                const paivitettyPaikka = {
                    ...paikka,
                    varaus: varaus || null,
                    status: varaus ? varaus.status : "available"
                };

                luoKojupaikka(
                    paikka.number,
                    keskipiste,
                    paivitettyPaikka
                );

                kojupaikkaMaara = Math.max(
                    kojupaikkaMaara,
                    paikka.number + 1
                );

            });
        }

        paivitaAlueidenKojupaikkaNumerot();

        // Palautetaan tekstimerkinnät.
        palautaTekstimerkinnat(planData.tekstimerkinnat);

        // Palautetaan kartan näkymä
        map.setView(
            [planData.map.center.lat, planData.map.center.lng],
            planData.map.zoom
        );

        if (typeof map.setBearing === "function") {
            map.setBearing(planData.map.bearing || 0);
        }

        console.log("Suunnitelma ladattu:", planData);

        updateSaveStatus("saved", "Suunnitelma ladattu: " + currentPlanName);

        return true;

    } catch (error) {

        console.error("Suunnitelman lataaminen epäonnistui:", error);
        alert("Suunnitelman lataaminen epäonnistui: " + error.message);

        return false;

    } finally {

        autosavePaused = false;
        console.log("Automaattitallennus jatkuu.");
    }
}


const viimeksiAktiivinenSuunnitelma =
    localStorage.getItem("viimeksiAktiivinenSuunnitelma");

if (viimeksiAktiivinenSuunnitelma) {
    restorePlanFromDatabase(viimeksiAktiivinenSuunnitelma);
}


async function restorePublishedPlan() {

    autosavePaused = true;

    try {

        // Pysäytetään odottava automaattitallennus
        clearTimeout(autosaveTimer);
        autosaveTimer = null;

        // Odotetaan käynnissä olevien tallennusten valmistumista
        if (autosaveInProgress) {
            await autosaveInProgress;
        }

        if (autosavePending) {
            await savePendingChanges();
        }

        // Haetaan julkaistu suunnitelma Cloudflare Workerilta
        const planData = await window.planStorage.getPublishedPlan();

        // Haetaan julkaistun suunnitelman varaukset
        let publishedReservations = [];

        const publishCodeInput = document.getElementById(
            "julkaisuKoodiInput"
        );

        const publishCode = publishCodeInput?.value.trim();

        if (!publishCode) {
            throw new Error("Anna julkaisukoodi ennen suunnitelman avaamista.");
        }

        const reservationResult =
            await window.planStorage.getPublishedReservations(
                publishCode.trim()
            );

        if (
            !reservationResult ||
            reservationResult.success !== true ||
            !Array.isArray(reservationResult.reservations)
        ) {
            throw new Error("Varauslistan vastauksessa oli virhe.");
        }

        publishedReservations = reservationResult.reservations;

        console.log(
            "Julkaistun suunnitelman varaukset haettu:",
            publishedReservations
        );

        console.log(
            "VARAUSLISTAN SISÄLTÖ:",
            JSON.stringify(publishedReservations, null, 2)
        );

        if (!planData) {
            throw new Error("Julkaistua suunnitelmaa ei löytynyt.");
        }

        console.log("Julkaistu suunnitelma haettu:", planData);

        // Tarkistetaan suunnitelman perustiedot
        if (
            planData.version !== 1 ||
            !Array.isArray(planData.kojupaikat) ||
            !Array.isArray(planData.parkit) ||
            !planData.map ||
            !planData.map.center ||
            typeof planData.map.zoom !== "number"
        ) {
            throw new Error(
                "Julkaistun suunnitelman tiedot ovat virheellisessä muodossa."
            );
        }

        // Tyhjennetään nykyinen kartta
        clearCurrentPlan();

        // Asetetaan julkaistu suunnitelma aktiiviseksi
        currentPlanName = planData.name || "Julkaistu suunnitelma";
        currentPlanId = planData.id || crypto.randomUUID();

        // Tallennetaan julkaistun suunnitelman nimi viimeksi aktiiviseksi
        localStorage.setItem(
            "viimeksiAktiivinenSuunnitelma",
            currentPlanName
        );

        // Palautetaan pysäköintialueet
        planData.parkit.forEach(function (area) {

            const corners = area.coordinates.map(function (corner) {
                return L.latLng(corner.lat, corner.lng);
            });

            luoparkki(
                area.number,
                area.name,
                area.entrance,
                area.exit,
                null,
                corners,
                area.type || "tavallinen"
            );

            // Palautetaan tallennetut sisään- ja ulosajoreitit.
            const tallennettuParkki = parkit.get(area.number);

            if (tallennettuParkki) {

                // Uusi tallennusmuoto.
                if (
                    area.direction &&
                    (area.direction.entrance || area.direction.exit)
                ) {
                    tallennettuParkki.direction = {
                        entrance: area.direction.entrance || null,
                        exit: area.direction.exit || null
                    };

                } else {
                    // Vanhan tallennusmuodon yhteensopivuus.
                    tallennettuParkki.direction = {
                        entrance: area.direction?.points
                            ? area.direction
                            : null,
                        exit: null
                    };
                }
            }

            if (tallennettuParkki && tallennettuParkki.direction) {
                piirraParkinAjosuunta(tallennettuParkki);
            }

        });

        // Palautetaan alueet
        if (Array.isArray(planData.alueet)) {

            planData.alueet.forEach(function (area) {

                const koordinaatit = area.koordinaatit.map(function (point) {
                    return L.latLng(point.lat, point.lng);
                });

                luoAlue(
                    area.id,
                    area.kirjain,
                    area.vari,
                    koordinaatit
                );
            });

        }

        // Palautetaan kojupaikat ja yhdistetään niiden varaukset
        planData.kojupaikat.forEach(function (paikka) {

            const keskipiste = L.latLng(
                paikka.center.lat,
                paikka.center.lng
            );

            // Etsitään mahdollinen varaus kojupaikan tunnisteella
            const varaus = publishedReservations.find(function (item) {
                return item.stall_id === paikka.id;
            });

            // Liitetään varaus kojupaikan tietoihin
            const kojupaikanData = {
                ...paikka,
                varaus: varaus || paikka.varaus || null
            };

            luoKojupaikka(
                paikka.number,
                keskipiste,
                kojupaikanData
            );

            kojupaikkaMaara = Math.max(
                kojupaikkaMaara,
                paikka.number + 1
            );

        });

        // Päivitetään alueiden kojupaikkanumerot
        paivitaAlueidenKojupaikkaNumerot();

        // Palautetaan tekstimerkinnät.
        palautaTekstimerkinnat(planData.tekstimerkinnat);

        // Palautetaan kartan näkymä
        map.setView(
            [planData.map.center.lat, planData.map.center.lng],
            planData.map.zoom
        );

        if (typeof map.setBearing === "function") {
            map.setBearing(planData.map.bearing || 0);
        }

        updateSaveStatus(
            "saved",
            "Julkaistu suunnitelma ladattu: " + currentPlanName
        );

        console.log("Julkaistu suunnitelma palautettu kartalle:", planData);

        return true;

    } catch (error) {

        console.error(
            "Julkaistun suunnitelman lataaminen epäonnistui:",
            error
        );

        alert(
            "Julkaistun suunnitelman lataaminen epäonnistui: " +
            error.message
        );

        return false;

    } finally {

        autosavePaused = false;

    }

}


// JULKAISTUN SUUNNITELMAN AVAAMINEN

const avaaJulkaistuSuunnitelmaNappi =
    document.getElementById("avaaJulkaistuSuunnitelma");

avaaJulkaistuSuunnitelmaNappi.addEventListener("click", async function () {

    const vahvistus = confirm(
        "Haluatko avata julkaistun suunnitelman?\n\n" +
        "Nykyinen kartta korvataan julkaistulla suunnitelmalla."
    );

    if (!vahvistus) {
        return;
    }

    avaaJulkaistuSuunnitelmaNappi.disabled = true;

    try {

        await restorePublishedPlan();

    } finally {

        avaaJulkaistuSuunnitelmaNappi.disabled = false;

    }
});


// Piirtää tallennetut sisään- ja ulosajoreitit kartalle.
function piirraParkinAjosuunta(parkki) {

    if (!parkki || !parkki.direction) {
        return;
    }

    // Poistetaan mahdolliset aikaisemmat reitit.
    if (parkki.directionLayer) {
        map.removeLayer(parkki.directionLayer);
    }

    const reittiLayer = L.layerGroup();

    // Piirtää yhden reitin ja sen suuntanuolet.
    function piirraReitti(reitti, vari) {

        if (
            !reitti ||
            !Array.isArray(reitti.points) ||
            reitti.points.length < 2
        ) {
            return;
        }

        const pisteet = reitti.points.map(function (piste) {
            return [piste.lat, piste.lng];
        });

        // Piirretään reittiviiva.
        L.polyline(pisteet, {
            color: vari,
            weight: 5,
            opacity: 0.9
        }).addTo(reittiLayer);

        // Nuolten määrä reitin pituuden perusteella.
        // Noin yksi nuoli jokaista 30 metriä kohden.
        const reitinPituus = L.polyline(pisteet).getLatLngs()
            .reduce(function (summa, piste, indeksi, kaikki) {

                if (indeksi === 0) return summa;

                return summa + kaikki[indeksi - 1].distanceTo(piste);

            }, 0);

        const nuolienMaara = Math.max(
            1,
            Math.floor(reitinPituus / 30)
        );

        
        for (let i = 1; i <= nuolienMaara; i++) {

            const indeksi = Math.round(
                i * (pisteet.length - 1) / nuolienMaara
            );

            // Käytetään nuolen suunnan laskennassa juuri kyseistä osuutta.
            const alkuIndeksi = Math.max(0, indeksi - 1);

            const nuoli = luoAjosuunnanNuoli([
                pisteet[alkuIndeksi],
                pisteet[indeksi]
            ]);

            const nuolenElementti = nuoli.options.icon.options.html
                .replace("#ffcc00", vari);

            nuoli.setIcon(L.divIcon({
                className: "ajosuunta-nuoli",
                html: nuolenElementti,
                iconSize: [48, 32],
                iconAnchor: [24, 16]
            }));

            nuoli.addTo(reittiLayer);
        }

    }

    // Vihreä sisäänajoreitti.
    piirraReitti(
        parkki.direction.entrance,
        "#16a34a"
    );

    // Punainen ulosajoreitti.
    piirraReitti(
        parkki.direction.exit,
        "#dc2626"
    );

    parkki.directionLayer = reittiLayer;

    if (naytaParkitKartalla) {
        reittiLayer.addTo(map);
    }
}
