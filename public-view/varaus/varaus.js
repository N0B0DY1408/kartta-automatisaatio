
// =================================
// VARAUSNÄKYMÄN ELEMENTIT
// =================================

const accessSection = document.getElementById("accessSection");
const reservationSection = document.getElementById("reservationSection");
const confirmationSection = document.getElementById("confirmationSection");

const accessButton = document.getElementById("accessButton");

const reservationForm = document.getElementById("reservationForm");

let selectedStallNumber = null;

let selectedStallId = null;

let reservationMap = null;

let stalls = new Map();

let stallElements = new Map();

// Julkaistussa suunnitelmassa jo varatut myyntipaikat.
let reservedStalls = new Set();

// =================================
// VARAUSKOODIN TARKISTAMINEN
// =================================

const workerUrl =
"https://kartta-julkaisupalvelu.tuikkamatias.workers.dev";

accessButton.addEventListener("click", async function () {

    const accessCode = document.getElementById(
        "reservationAccessCode"
    ).value.trim();

    if (!accessCode) {
        alert("Syötä ensin varauskoodi.");
        return;
    }

    accessButton.disabled = true;
    accessButton.textContent = "Tarkistetaan...";

    try {

        // Haetaan julkaistun suunnitelman tunniste.
        const planResponse = await fetch(
            `${workerUrl}/plan`,
            { cache: "no-store" }
        );

        if (!planResponse.ok) {
            throw new Error("Julkaistua suunnitelmaa ei löytynyt.");
        }

        const plan = await planResponse.json();

        if (!plan.id) {
            throw new Error("Suunnitelman tunniste puuttuu.");
        }

        // Tarkistetaan varauskoodi Workerilta.
        const accessResponse = await fetch(
            `${workerUrl}/reservation/access`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    planId: plan.id,
                    code: accessCode
                })
            }
        );

        const result = await accessResponse.json();

        if (!accessResponse.ok) {
            throw new Error(
                result.error || "Varauskoodin tarkistaminen epäonnistui."
            );
        }

        // Varauskoodi hyväksyttiin.

        console.log("Ennen näkymän vaihtoa:", document.getElementById("map"));

        accessSection.hidden = true;
        reservationSection.hidden = false;

        console.log("Näkymän vaihdon jälkeen:", document.getElementById("map"));

        // Odotetaan, että selain päivittää näkymän.
        requestAnimationFrame(async function () {
            await loadReservationPlan();
        });

        // Odotetaan, että selain päivittää näkymän.
        requestAnimationFrame(async function () {
            await loadReservationPlan();
        });

    } catch (error) {

        if (error.message === "Tämä kojupaikka on jo varattu.") {
            alert(error.message);
        } else {
            console.error("Varauksen tallentaminen epäonnistui:", error);
            alert(error.message);
        }

    } finally {

        accessButton.disabled = false;
        accessButton.textContent = "Jatka";

    }

});

// =================================
// VARAUSLOMAKKEEN TESTIVAIHE
// =================================

reservationForm.addEventListener("submit", async function (event) {

    event.preventDefault();

    if (selectedStallId === null) {
        alert("Valitse ensin kojupaikka kartalta.");
        return;
    }

    const stallName = document.getElementById("stallName").value.trim();
    const sellerName = document.getElementById("sellerName").value.trim();
    const sellerEmail = document.getElementById("sellerEmail").value.trim();
    const sellerPhone = document.getElementById("sellerPhone").value.trim();

    if (!stallName) {
        alert("Anna kojulle nimi.");
        return;
    }

    const accessCode = document.getElementById(
        "reservationAccessCode"
    ).value.trim();

    const planResponse = await fetch(
        `${workerUrl}/plan`,
        { cache: "no-store" }
    );

    if (!planResponse.ok) {
        alert("Julkaistua suunnitelmaa ei löytynyt.");
        return;
    }

    const plan = await planResponse.json();

    const submitButton = reservationForm.querySelector(
        'button[type="submit"]'
    );

    submitButton.disabled = true;
    submitButton.textContent = "Tallennetaan...";

    try {

        const response = await fetch(
            `${workerUrl}/reservation/create`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    planId: plan.id,
                    code: accessCode,
                    stallId: selectedStallId,
                    stallNumber: selectedStallNumber,
                    stallName: stallName,
                    sellerName: sellerName,
                    sellerEmail: sellerEmail,
                    sellerPhone: sellerPhone
                })
            }
        );

        const result = await response.json();

        if (!response.ok) {
            throw new Error(
                result.error || "Varauksen tallentaminen epäonnistui."
            );
        }

        reservationSection.hidden = true;
        confirmationSection.hidden = false;

        document.getElementById("confirmationMessage").textContent =
            "Varauspyyntösi on vastaanotettu onnistuneesti. " +
            "Varaustunnus: " + result.reservationId;

    } catch (error) {

        console.error("Varauksen tallentaminen epäonnistui:", error);
        alert(error.message);

    } finally {

        submitButton.disabled = false;
        submitButton.textContent = "Lähetä varauspyyntö";

    }

});


// =================================
// JULKAISTUN SUUNNITELMAN LATAAMINEN
// =================================

async function loadReservationPlan() {

    try {

        console.log("Ennen suunnitelman hakua:", document.getElementById("map"));

        const response = await fetch(
            "https://kartta-julkaisupalvelu.tuikkamatias.workers.dev/plan",
            {
                cache: "no-store"
            }
        );

        if (!response.ok) {
            throw new Error("Suunnitelman lataaminen epäonnistui.");
        }

        const plan = await response.json();

        // Haetaan jo varatut myyntipaikat.
        const reservationResponse = await fetch(
            `${workerUrl}/reservation/public-list`,
            { cache: "no-store" }
        );

        if (!reservationResponse.ok) {
            throw new Error("Varaustietojen hakeminen epäonnistui.");
        }

        const reservationData = await reservationResponse.json();

        // Tallennetaan varattujen myyntipaikkojen tunnisteet.
        const reservedStallIds = new Set(
            (reservationData.reservations || []).map(function (reservation) {
                return reservation.stall_id;
            })
        );

        // Haetaan varattujen myyntipaikkojen tiedot.
        const reservationsResponse = await fetch(
            `${workerUrl}/reservation/public-list`,
            { cache: "no-store" }
        );

        if (!reservationsResponse.ok) {
            throw new Error("Varattujen myyntipaikkojen hakeminen epäonnistui.");
        }

        const reservationsData = await reservationsResponse.json();

        // Tallennetaan varattujen myyntipaikkojen tunnisteet.
        reservedStalls = new Set(
            (reservationsData.reservations || []).map(function (reservation) {
                return reservation.stall_id;
            })
        );

        console.log("Suunnitelman lataamisen jälkeen:", document.getElementById("map"));

        if (!plan.map || !plan.map.center ||
            !Array.isArray(plan.kojupaikat)) {
            throw new Error("Suunnitelman tiedot eivät ole oikeassa muodossa.");
        }

        createReservationMap(plan, reservedStallIds);
        createReservationStallList(plan.kojupaikat, reservedStallIds);

    } catch (error) {

        console.error("Varauskartan lataaminen epäonnistui:", error);

        document.getElementById("stallDetails").textContent =
            "Kartan lataaminen epäonnistui: " + error.message;

    }

}

// =================================
// VARAUSKARTAN LUOMINEN
// =================================

function createReservationMap(plan, reservedStallIds) {

    console.log("Ennen map.remove:", document.getElementById("map"));
    console.log("Onko map olemassa:", map);

    if (reservationMap) {
        reservationMap.remove();
        reservationMap = null;
    }

    console.log("Map.remove-kohdan jälkeen:", document.getElementById("map"));

    const mapContainer = document.getElementById("map");

    console.log("Karttaelementti ennen Leaflet-alustusta:", mapContainer);
    console.log("Varausosion sisältö:", reservationSection.innerHTML);

    const center = [
        plan.map.center.lat,
        plan.map.center.lng
    ];

    reservationMap = L.map(mapContainer).setView(
        center,
        plan.map.zoom
    );

    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap'
    }).addTo(reservationMap);

    plan.kojupaikat.forEach(function (paikka) {

        const isReserved = reservedStallIds.has(paikka.id);

        const stallColor = isReserved ? "#d32f2f" : "#3388ff";

        const coordinates = paikka.coordinates.map(function (corner) {
            return [
                corner.lat,
                corner.lng
            ];
        });

        const stall = L.polygon(coordinates, {
            color: stallColor,
            weight: 2,
            fillColor: stallColor,
            fillOpacity: 0.35
        }).addTo(reservationMap);

        const popupContent = document.createElement("div");

        const popupTitle = document.createElement("strong");
        popupTitle.textContent = `Kojupaikka #${paikka.number}`;

        popupContent.append(popupTitle);

        stall.bindPopup(popupContent);

        stalls.set(paikka.id, stall);

        if (!isReserved) {
            stall.on("click", function () {
                selectReservationStall(paikka.id);
            });
        }

    });

}

// =================================
// KOJUPAIKKOJEN LISTA
// =================================

function createReservationStallList(kojupaikat, reservedStallIds) {

    const list = document.getElementById("stallList");

    list.innerHTML = "";

    stallElements.clear();

    kojupaikat.forEach(function (paikka) {

        const kojuDiv = document.createElement("div");
        kojuDiv.className = "koju";

        const isReserved = reservedStallIds.has(paikka.id);

        if (isReserved) {
            kojuDiv.classList.add("koju-varattu");
        }

        const title = document.createElement("h3");
        title.textContent = `Kojupaikka #${paikka.number}`;

        kojuDiv.append(title);

        stallElements.set(paikka.id, kojuDiv);

        if (!isReserved) {
            kojuDiv.addEventListener("click", function () {
                selectReservationStall(paikka.id);
            });
        }

        list.appendChild(kojuDiv);

    });

}

// =================================
// KOJUPAIKAN VALINTA
// =================================

function selectReservationStall(id) {

    console.log("Valittavan kojun ID:", id);
    console.log("Löytyykö listaelementti:", stallElements.get(id));
    console.log("Löytyykö karttapolygoni:", stalls.get(id));

    const selectedElement = stallElements.get(id);
    const selectedStall = stalls.get(id);

    if (!selectedElement || !selectedStall) {
        return;
    }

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

    // Tallennetaan uusi valinta.
    selectedStallId = id;

    selectedStallNumber = Number(
        selectedElement.querySelector("h3").textContent.replace(
            "Kojupaikka #",
            ""
        )
    );

    // Korostetaan valittu kojupaikka.
    selectedElement.classList.add("koju-highlight");

    selectedStall.setStyle({
        color: "#ffcc00",
        weight: 4,
        fillColor: "#ffcc00",
        fillOpacity: 0.5
    });

    selectedStall.bringToFront();

    // Siirretään kartta valitun kojupaikan kohdalle.
    reservationMap.setView(
        selectedStall.getBounds().getCenter(),
        19,
        {
            animate: true
        }
    );

    selectedStall.openPopup();

    // Päivitetään tietopaneeli.
    document.getElementById("stallDetails").textContent =
        "Valittu kojupaikka: #" + selectedStallNumber;

}