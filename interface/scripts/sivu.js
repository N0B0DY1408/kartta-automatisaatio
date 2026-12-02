const kytkin = document.getElementById("nakymaSwitch");

const tavallinenNakyma = document.getElementById("tavallinenNakyma");

const kojupaikkaMuokkausNakyma = document.getElementById("kojupaikkaMuokkausSisalto");

const alueNakyma = document.getElementById("alueNakyma");

const nakymaTeksti = document.getElementById("nakymaTeksti");

const naytaKojutKytkin = document.getElementById("naytaKojut");

const naytaParkitKytkin = document.getElementById("naytaParkit");

const valitunKojupaikanTiedot = document.getElementById("valitunKojupaikanTiedot");

const muokkausKojuNumero = document.getElementById("muokkausKojuNumero");

const muokkausKojuNimi = document.getElementById("muokkausKojuNimi");

const muokkausKojuLeveys = document.getElementById("muokkausKojuLeveys");

const muokkausKojuKorkeus = document.getElementById("muokkausKojuKorkeus");

const muokkausKojuRotaatiokulma = document.getElementById("muokkausKojuRotaatiokulma");

let kojupaikanSiirtoKaynnissa = false;

let tekstimerkinnanLisaysKaynnissa = false;

const navTabs = document.querySelectorAll(".nav-tab");
const navContents = document.querySelectorAll(".nav-content");

function lopetaKaikkiPiirtotilat() {

    // Lopetetaan kojupaikkojen lisääminen.
    if (window.kojuPlacementMode) {
        window.kojuPlacementMode = false;

        const painike = document.getElementById("lisaaKojupaikkaButton");
        const tila = document.getElementById("kojuLisaysTila");

        if (painike) {
            painike.textContent = "+ Lisää kojupaikka";
        }

        if (tila) {
            tila.style.display = "none";
        }
    }

    // Lopetetaan parkkialueen piirtäminen.
    if (typeof aktiivinenParkkiTyyppi !== "undefined" &&
        aktiivinenParkkiTyyppi !== null) {

        map.pm.disableDraw();
        aktiivinenParkkiTyyppi = null;
    }

    // Lopetetaan ajosuunnan piirtäminen.
    if (aktiivinenAjosuuntaParkki) {

        const parkki = aktiivinenAjosuuntaParkki;

        // Poistetaan keskeneräinen reitti kartalta.
        if (parkki.directionLayer) {
            map.removeLayer(parkki.directionLayer);
            parkki.directionLayer = null;
        }

        // Palautetaan parkkialueen popup.
        parkki.layer.bindPopup(parkki.popupContent);

        // Palautetaan ajosuuntapainikkeen teksti.
        if (parkki.element) {
            const painikkeet = parkki.element.querySelectorAll("button");

            painikkeet.forEach(function (painike) {
                if (painike.textContent === "Valmis") {
                    painike.textContent = "Määritä ajosuunta";
                }
            });
        }

        aktiivinenAjosuuntaParkki = null;
        ajosuunnanVaihe = null;
        ajosuunnanPisteet = [];
    }

    // Lopetetaan alueiden piirtäminen.
    if (alueidenPiirtoKaynnissa) {
        vaihdaAlueidenPiirtotila();

        alueidenPiirtoPainike.textContent = "Piirrä alueita";
        alueLisaysTila.style.display = "none";
    }

    // Lopetetaan mahdollinen muu Leaflet-Geoman-piirtotila.
    map.pm.disableDraw();
}

navTabs.forEach(function (tab) {
    tab.addEventListener("click", function () {
        const targetId = tab.dataset.tab;

        lopetaKaikkiPiirtotilat();

        navTabs.forEach(function (item) {
            item.classList.remove("active");
        });

        navContents.forEach(function (content) {
            content.style.display = "none";
        });

        tab.classList.add("active");

        document.getElementById(targetId).style.display = "flex";
    });
});



// Näkymän vaihtaminen
kytkin.addEventListener("change", function () {

    const valittuNakyma = Number(kytkin.value);

    lopetaKaikkiPiirtotilat();

    // Piilotetaan kaikki näkymät ensin.
    tavallinenNakyma.style.display = "none";
    kojupaikkaMuokkausNakyma.style.display = "none";
    alueNakyma.style.display = "none";

    // Jos poistutaan alueiden suunnittelunäkymästä,
    // lopetetaan mahdollinen alueiden piirtäminen.
    if (valittuNakyma !== 2) {

        if (alueidenPiirtoKaynnissa) {
            vaihdaAlueidenPiirtotila();
        }

        naytaAlueet(false);
    }

    // Kojut
    if (valittuNakyma === 0) {

        tavallinenNakyma.style.display = "";
        document.getElementById("markers").style.display = "";
        document.getElementById("parkit").style.display = "none";

        // Palautetaan kojut kartalle käyttäjän näkyvyysasetuksen mukaan.
        naytaKojut(naytaKojutKytkin.checked);

        naytaParkit(false);
        nakymaTeksti.textContent = "Kojut";
    }

    // Parkit
    else if (valittuNakyma === 1) {

        tavallinenNakyma.style.display = "";
        document.getElementById("markers").style.display = "none";
        document.getElementById("parkit").style.display = "";

        naytaKojut(false);
        naytaParkit(true);

        nakymaTeksti.textContent = "Parkit";
    }

    // Alueiden suunnittelu
    else if (valittuNakyma === 2) {

        alueNakyma.style.display = "block";

        nakymaTeksti.textContent = "Alueiden suunnittelu";

        naytaAlueet(true);
    }


    // Päivitetään yläpalkin toimintopainikkeet valitun näkymän mukaan.
    document.getElementById("kojuToiminnot").style.display =
        valittuNakyma === 0 ? "block" : "none";

    document.getElementById("parkkiToiminnot").style.display =
        valittuNakyma === 1 ? "block" : "none";

    document.getElementById("alueToiminnot").style.display =
        valittuNakyma === 2 ? "block" : "none";


    setTimeout(function () {
        map.invalidateSize();
    }, 100);

});

// Asetetaan oikea näkymä heti sivun latautuessa.
kytkin.dispatchEvent(new Event("change"));


// Kojut kartalla päälle / pois
naytaKojutKytkin.addEventListener("change", function () {
    naytaKojut(naytaKojutKytkin.checked);
});


// Parkkipaikat kartalla päälle / pois
naytaParkitKytkin.addEventListener("change", function () {
    naytaParkit(naytaParkitKytkin.checked);
});


const searchInput = document.getElementById("haku");

searchInput.addEventListener("input", function () {

    const searchValue = this.value.toLowerCase().trim();
    const kojuElementit = document.querySelectorAll(".koju");

    kojuElementit.forEach(koju => {
        const number = koju.querySelector("p").textContent.toLowerCase();
        const title = koju.querySelector("h3").textContent.toLowerCase();

        const kojuData = Array.from(kojupaikat.values()).find(data =>
            data.element === koju
        );

        const alueNumero = kojuData?.alueNumero?.toString() || "";

        const searchText = number + " " + title + " " + alueNumero;

        koju.style.display = searchText.includes(searchValue) ? "" : "none";
    });

    const ryhmat = document.querySelectorAll(
        "#kojuAlueRyhmaContainer details, #alueettomatKojutRyhma"
    );

    ryhmat.forEach(ryhma => {
        const loytyyTuloksia = Array.from(
            ryhma.querySelectorAll(".koju")
        ).some(koju => koju.style.display !== "none");

        ryhma.open = searchValue === "" || loytyyTuloksia;
    });
});


const ohjeetButton = document.getElementById("avaaOhjeet");

ohjeetButton.addEventListener("click", function () {
    window.planStorage.openHelp();
});

const alueidenPiirtoPainike = document.getElementById("alueidenPiirto");
const alueLisaysTila = document.getElementById("alueLisaysTila");

alueidenPiirtoPainike.addEventListener("click", function () {

    vaihdaAlueidenPiirtotila();

    if (alueidenPiirtoKaynnissa) {

        alueidenPiirtoPainike.textContent = "Lopeta alueiden piirtäminen";
        alueLisaysTila.style.display = "inline";

    } else {

        alueidenPiirtoPainike.textContent = "Piirrä alueita";
        alueLisaysTila.style.display = "none";

    }

});

// Tekstimerkinnän lisäämisen painike.
const tekstimerkinnanLisaysPainike = document.getElementById("tekstimerkinnanLisays");

tekstimerkinnanLisaysPainike.addEventListener("click", function () {

    vaihdaTekstimerkinnanLisaysTila();

    if (tekstimerkinnanLisaysKaynnissa) {

        tekstimerkinnanLisaysPainike.textContent = "Lopeta tekstimerkintä";

    } else {

        tekstimerkinnanLisaysPainike.textContent = "Lisää tekstimerkintä";

    }

});

// KEHITYSTILAN VÄRIEN KÄÄNTÖ
document.addEventListener("DOMContentLoaded", async function () {

    try {
        const settings = await window.appSettings.getSettings();

        if (settings.isDevInvertEnabled) {

            // Käännetään värit automaattisesti
            document.body.classList.add("inverted");

            // Näytetään kehittäjän värien kääntöpainike
            const button = document.getElementById("devInvertButton");

            if (button) {
                button.hidden = false;
            }
        }

    } catch (error) {
        console.error("Kehitystilan asetusten lataaminen epäonnistui:", error);
    }
});