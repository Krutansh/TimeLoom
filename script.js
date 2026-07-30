/* ==========================================
   TimeLoom Main JavaScript
========================================== */

const STORAGE_KEY = "timeloom_capsules";

function getCapsules(){
    const data = localStorage.getItem(STORAGE_KEY);
    return data ? JSON.parse(data) : [];
}

function saveCapsules(capsules){
    localStorage.setItem(STORAGE_KEY, JSON.stringify(capsules));
}

function generateID(){
    if(window.crypto && crypto.randomUUID){
        return crypto.randomUUID();
    }

    return Date.now().toString();
}

async function sha256(message){
    const msgBuffer = new TextEncoder().encode(message);
    const hashBuffer = await crypto.subtle.digest("SHA-256", msgBuffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));

    return hashArray
        .map(b => b.toString(16).padStart(2,"0"))
        .join("");
}

function isUnlocked(date){
    const unlock = new Date(date);
    const today = new Date();

    unlock.setHours(0,0,0,0);
    today.setHours(0,0,0,0);

    return today >= unlock;
}

function escapeHTML(value){
    return String(value || "")
        .replaceAll("&","&amp;")
        .replaceAll("<","&lt;")
        .replaceAll(">","&gt;")
        .replaceAll('"',"&quot;")
        .replaceAll("'","&#039;");
}

function getStatusText(capsule){
    return isUnlocked(capsule.unlockDate) ? "Unlocked" : "Locked";
}

function matchesSearch(capsule, searchTerm){
    const term = String(searchTerm || "").toLowerCase();

    if(!term){
        return true;
    }

    return [
        capsule.title,
        capsule.message,
        capsule.type,
        capsule.unlockDate
    ].some(item => String(item || "").toLowerCase().includes(term));
}

function deleteCapsule(id){
    const shouldDelete = confirm("Delete this time capsule?");

    if(!shouldDelete){
        return;
    }

    const capsules = getCapsules().filter(capsule => capsule.id !== id);
    saveCapsules(capsules);

    if(typeof renderCapsules === "function"){
        renderCapsules(document.getElementById("searchBox")?.value || "");
    }

    if(typeof renderPublicCapsules === "function"){
        renderPublicCapsules(document.getElementById("publicSearch")?.value || "");
    }
}

function getCapsule(id){
    return getCapsules().find(capsule => capsule.id === id);
}

function capsuleCard(capsule, showDelete){
    const unlocked = isUnlocked(capsule.unlockDate);
    const visibility = capsule.public ? "Public" : "Private";
    const statusClass = unlocked ? "public" : "locked";
    const safeTitle = escapeHTML(capsule.title);
    const safeType = escapeHTML(capsule.type);
    const safeDate = escapeHTML(capsule.unlockDate);
    const safeCreated = escapeHTML(capsule.created);

    let content = "";

    if(unlocked){
        if(capsule.type === "file" && capsule.fileData){
            content = `
                <p>Attached file: <strong>${escapeHTML(capsule.fileName)}</strong></p>
                <div class="capsule-actions">
                    <a class="btn-primary" href="${capsule.fileData}" download="${escapeHTML(capsule.fileName)}">Download File</a>
                </div>
            `;
        }
        else if(capsule.message){
            content = `<p>${escapeHTML(capsule.message)}</p>`;
        }
        else{
            content = `<p>This capsule is unlocked, but no readable content was saved.</p>`;
        }
    }
    else{
        const hint = capsule.password?.hint ? ` Password hint: ${escapeHTML(capsule.password.hint)}.` : "";
        content = `<p>This capsule will open on <strong>${safeDate}</strong>.${hint}</p>`;
    }

    const deleteButton = showDelete
        ? `<button class="danger" type="button" onclick="deleteCapsule('${capsule.id}')">Delete</button>`
        : "";

    return `
        <article class="capsule ${statusClass}">
            <h3>${safeTitle}</h3>
            <div class="meta">
                <span class="pill">${getStatusText(capsule)}</span>
                <span class="pill">${safeType}</span>
                <span class="pill">${visibility}</span>
                <span class="pill">Unlocks: ${safeDate}</span>
            </div>
            ${content}
            <p>Created: ${safeCreated}</p>
            <div class="capsule-actions">
                ${deleteButton}
            </div>
        </article>
    `;
}

function renderCapsules(searchTerm = ""){
    const capsuleList = document.getElementById("capsuleList");

    if(!capsuleList){
        return;
    }

    const capsules = getCapsules().filter(capsule => matchesSearch(capsule, searchTerm));

    if(capsules.length === 0){
        capsuleList.innerHTML = `<p class="empty-state">No matching capsules found.</p>`;
        return;
    }

    capsuleList.innerHTML = capsules
        .sort((a,b) => new Date(a.unlockDate) - new Date(b.unlockDate))
        .map(capsule => capsuleCard(capsule, true))
        .join("");
}

function renderPublicCapsules(searchTerm = ""){
    const publicCapsuleList = document.getElementById("publicCapsuleList");

    if(!publicCapsuleList){
        return;
    }

    const capsules = getCapsules()
        .filter(capsule => capsule.public && isUnlocked(capsule.unlockDate))
        .filter(capsule => matchesSearch(capsule, searchTerm));

    if(capsules.length === 0){
        publicCapsuleList.innerHTML = `<p class="empty-state">No public unlocked capsules are available yet.</p>`;
        return;
    }

    publicCapsuleList.innerHTML = capsules
        .sort((a,b) => new Date(b.unlockDate) - new Date(a.unlockDate))
        .map(capsule => capsuleCard(capsule, false))
        .join("");
}

async function addPassword(capsule, password, hint){
    if(!password){
        return capsule;
    }

    capsule.password = {
        hash:await sha256(password),
        hint:hint
    };

    return capsule;
}

const capsuleForm = document.getElementById("capsuleForm");

if(capsuleForm){
    capsuleForm.addEventListener("submit", async function(e){
        e.preventDefault();

        const title = document.getElementById("title").value.trim();
        const unlockDate = document.getElementById("unlockDate").value;
        const type = document.getElementById("contentType").value;
        const message = document.getElementById("message").value.trim();
        const file = document.getElementById("fileInput").files[0];
        const isPublic = document.getElementById("publicCapsule").checked;
        const usePassword = document.getElementById("usePassword").checked;
        const password = document.getElementById("password").value;
        const hint = document.getElementById("hint").value.trim();

        let capsule = {
            id:generateID(),
            title,
            unlockDate,
            type,
            message,
            public:isPublic,
            created:new Date().toLocaleString()
        };

        if(usePassword){
            capsule = await addPassword(capsule, password, hint);
        }

        if(type === "file" && file){
            const reader = new FileReader();

            reader.onload = function(){
                capsule.fileName = file.name;
                capsule.fileData = reader.result;
                finishSave(capsule);
            };

            reader.readAsDataURL(file);
            return;
        }

        finishSave(capsule);
    });
}

function finishSave(capsule){
    const capsules = getCapsules();

    capsules.push(capsule);
    saveCapsules(capsules);

    alert("Time Capsule Saved Successfully!");
    location.href = "locker.html";
}
