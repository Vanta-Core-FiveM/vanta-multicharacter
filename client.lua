local cam = nil
local charPed = nil
local loadScreenCheckState = false
local Core = exports['vanta-core']:GetCoreObject({ 'Functions', 'Config' })
local cached_player_skins = {}

local randommodels = { -- models possible to load when choosing empty slot
    'mp_m_freemode_01',
    'mp_f_freemode_01',
}

-- Main Thread

CreateThread(function()
    while true do
        Wait(0)
        if NetworkIsSessionStarted() then
            TriggerEvent('vanta-multicharacter:client:chooseChar')
            return
        end
    end
end)

-- Functions

local function loadModel(model)
    RequestModel(model)
    while not HasModelLoaded(model) do
        Wait(0)
    end
end

local function initializePedModel(model, data)
    CreateThread(function()
        if not model then
            model = joaat(randommodels[math.random(#randommodels)])
        end
        loadModel(model)
        charPed = CreatePed(2, model, Config.PedCoords.x, Config.PedCoords.y, Config.PedCoords.z - 0.98, Config.PedCoords.w, false, true)
        SetModelAsNoLongerNeeded(model)
        SetPedComponentVariation(charPed, 0, 0, 0, 2)
        FreezeEntityPosition(charPed, false)
        SetEntityInvincible(charPed, true)
        PlaceObjectOnGroundProperly(charPed)
        SetBlockingOfNonTemporaryEvents(charPed, true)
        if data then
            TriggerEvent('vanta-clothing:client:loadPlayerClothing', data, charPed)
        end
    end)
end

local function skyCam(bool)
    TriggerEvent('qb-weathersync:client:DisableSync')
    if bool then
        DoScreenFadeIn(1000)
        SetTimecycleModifier('hud_def_blur')
        SetTimecycleModifierStrength(1.0)
        FreezeEntityPosition(PlayerPedId(), false)
        cam = CreateCamWithParams('DEFAULT_SCRIPTED_CAMERA', Config.CamCoords.x, Config.CamCoords.y, Config.CamCoords.z, 0.0, 0.0, Config.CamCoords.w, 60.00, false, 0)
        SetCamActive(cam, true)
        RenderScriptCams(true, false, 1, true, true)
    else
        SetTimecycleModifier('default')
        SetCamActive(cam, false)
        DestroyCam(cam, true)
        RenderScriptCams(false, false, 1, true, true)
        FreezeEntityPosition(PlayerPedId(), false)
    end
end

local function getUiTranslations()
    local translations = {}
    for k in pairs(Lang.fallback and Lang.fallback.phrases or Lang.phrases) do
        if k:sub(1, 3) == 'ui.' then -- the old check was always true and sent every phrase to the UI
            translations[k:sub(4)] = Lang:t(k)
        end
    end
    return translations
end

local function openCharMenu(bool)
    Core.Functions.TriggerCallback('vanta-multicharacter:server:GetNumberOfCharacters', function(result, countries)
        SetNuiFocus(bool, bool)
        SendNUIMessage({
            action = 'ui',
            customNationality = Config.customNationality,
            toggle = bool,
            nChar = result,
            enableDeleteButton = Config.EnableDeleteButton,
            translations = getUiTranslations(),
            countries = countries,
        })
        skyCam(bool)
        if not loadScreenCheckState then
            ShutdownLoadingScreenNui()
            loadScreenCheckState = true
        end
    end)
end

local function deletePreviewPed()
    if charPed and DoesEntityExist(charPed) then
        SetEntityAsMissionEntity(charPed, true, true)
        DeleteEntity(charPed)
    end
    charPed = nil
end

-- Puts the player back where they logged out, inside their house or apartment if that's where they were.
local function spawnAtLastLocation(coords)
    local ped = PlayerPedId()
    DoScreenFadeOut(500)
    SetEntityCoords(ped, coords.x, coords.y, coords.z)
    SetEntityHeading(ped, coords.w or coords.a or 0.0)
    FreezeEntityPosition(ped, false)
    SetEntityVisible(ped, true)

    local insideMeta = Core.Functions.GetPlayerData().metadata['inside'] or {}
    local apartment = insideMeta.apartment or {}
    if insideMeta.house then
        TriggerEvent('qb-houses:client:LastLocationHouse', insideMeta.house)
    elseif apartment.apartmentType and apartment.apartmentId then
        TriggerEvent('qb-apartments:client:LastLocationHouse', apartment.apartmentType, apartment.apartmentId)
    end

    TriggerServerEvent('Vanta:Server:OnPlayerLoaded')
    Wait(2000)
    DoScreenFadeIn(250)
end

-- Registers a client event under its Vanta name and, while Vanta Core's QBCore compatibility is on,
-- under the old qb-multicharacter name that other qb resources still trigger (qb-houses does).
local function registerEvent(name, handler)
    RegisterNetEvent(name, handler)
    if Core.Config.Compat and Core.Config.Compat.QBCore then
        RegisterNetEvent((name:gsub('^vanta%-multicharacter:', 'qb-multicharacter:')), handler)
    end
end

-- Events

registerEvent('vanta-multicharacter:client:closeNUIdefault', function() -- This event is only for no starting apartments
    deletePreviewPed()
    SetNuiFocus(false, false)
    DoScreenFadeOut(500)
    Wait(2000)
    SetEntityCoords(PlayerPedId(), Config.DefaultSpawn.x, Config.DefaultSpawn.y, Config.DefaultSpawn.z)
    TriggerServerEvent('Vanta:Server:OnPlayerLoaded')
    TriggerServerEvent('qb-houses:server:SetInsideMeta', 0, false)
    TriggerServerEvent('qb-apartments:server:SetInsideMeta', 0, 0, false)
    Wait(500)
    openCharMenu()
    SetEntityVisible(PlayerPedId(), true)
    Wait(500)
    DoScreenFadeIn(250)
    TriggerEvent('qb-weathersync:client:EnableSync')
    TriggerEvent('vanta-clothing:client:CreateFirstCharacter')
end)

registerEvent('vanta-multicharacter:client:closeNUI', function()
    deletePreviewPed()
    SetNuiFocus(false, false)
end)

registerEvent('vanta-multicharacter:client:chooseChar', function()
    SetNuiFocus(false, false)
    DoScreenFadeOut(10)
    Wait(1000)
    local interior = GetInteriorAtCoords(Config.Interior.x, Config.Interior.y, Config.Interior.z - 18.9)
    LoadInterior(interior)
    while not IsInteriorReady(interior) do
        Wait(1000)
    end
    FreezeEntityPosition(PlayerPedId(), true)
    SetEntityCoords(PlayerPedId(), Config.HiddenCoords.x, Config.HiddenCoords.y, Config.HiddenCoords.z)
    Wait(1500)
    ShutdownLoadingScreen()
    ShutdownLoadingScreenNui()
    openCharMenu(true)
end)

registerEvent('vanta-multicharacter:client:spawnLastLocation', function(coords, cData)
    -- The apartment lookup is only for the home blip. It used to gate the whole spawn, so without
    -- qb-apartments the player was left on a black screen.
    if (GetResourceState('vanta-apartments') == 'started' or GetResourceState('qb-apartments') == 'started') then
        local apartment = Core.Functions.TriggerCallback('apartments:GetOwnedApartment', cData.citizenid)
        if apartment then
            TriggerEvent('apartments:client:SetHomeBlip', apartment.type)
        end
    end
    spawnAtLastLocation(coords)
end)

-- NUI Callbacks

local function playCharacter(cData)
    DoScreenFadeOut(10)
    TriggerServerEvent('vanta-multicharacter:server:loadUserData', cData and cData.citizenid)
    deletePreviewPed()
    if Config.SkipSelection then
        SetNuiFocus(false, false)
        skyCam(false)
    else
        openCharMenu(false)
    end
end

RegisterNUICallback('closeUI', function(data, cb) -- the old handler read an undefined `data` and errored
    playCharacter(data and data.cData)
    cb('ok')
end)

RegisterNUICallback('selectCharacter', function(data, cb)
    playCharacter(data.cData)
    cb('ok')
end)

RegisterNUICallback('disconnectButton', function(_, cb)
    deletePreviewPed()
    TriggerServerEvent('vanta-multicharacter:server:disconnect')
    cb('ok')
end)

RegisterNUICallback('cDataPed', function(nData, cb)
    local cData = nData.cData
    deletePreviewPed()
    if cData ~= nil then
        local cached = cached_player_skins[cData.citizenid]
        if not cached then
            local model, skin = Core.Functions.TriggerCallback('vanta-multicharacter:server:getSkin', cData.citizenid)
            cached = { model = tonumber(model), skin = skin }
            cached_player_skins[cData.citizenid] = cached
        end

        -- A character without a saved skin used to hit json.decode(nil) here and show no ped at all.
        if cached.model then
            initializePedModel(cached.model, cached.skin and json.decode(cached.skin))
        else
            initializePedModel()
        end
    else
        initializePedModel()
    end
    cb('ok')
end)

RegisterNUICallback('setupCharacters', function(_, cb)
    Core.Functions.TriggerCallback('vanta-multicharacter:server:setupCharacters', function(result)
        cached_player_skins = {}
        SendNUIMessage({
            action = 'setupCharacters',
            characters = result
        })
        cb('ok')
    end)
end)

RegisterNUICallback('removeBlur', function(_, cb)
    SetTimecycleModifier('default')
    cb('ok')
end)

RegisterNUICallback('createNewCharacter', function(data, cb)
    local cData = data
    DoScreenFadeOut(150)
    if cData.gender == Lang:t('ui.male') then
        cData.gender = 0
    elseif cData.gender == Lang:t('ui.female') then
        cData.gender = 1
    end
    TriggerServerEvent('vanta-multicharacter:server:createCharacter', cData)
    Wait(500)
    cb('ok')
end)

RegisterNUICallback('removeCharacter', function(data, cb)
    TriggerServerEvent('vanta-multicharacter:server:deleteCharacter', data.citizenid)
    deletePreviewPed()
    TriggerEvent('vanta-multicharacter:client:chooseChar')
    cb('ok')
end)

-- The page asks for the accent colour (Config.UI.Accent in vanta-core) once it has loaded
RegisterNUICallback('vantaAccent', function(_, cb)
    cb({ accent = exports['vanta-core']:GetUIAccent() })
end)
