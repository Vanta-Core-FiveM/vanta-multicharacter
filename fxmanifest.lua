fx_version 'cerulean'
game 'gta5'
lua54 'yes'
name 'vanta-multicharacter'
author 'Vanta Core'
description 'Character selection and creation for Vanta Core, forked from qb-multicharacter'
version '1.0.0'
repository 'https://github.com/Vanta-Core-FiveM/vanta-multicharacter'

-- Lets resources that depend on qb-multicharacter run with this one instead.
provide 'qb-multicharacter'

shared_scripts {
    '@vanta-core/shared/locale.lua',
    'locales/en.lua',
    'locales/*.lua',
    'config.lua'
}

client_scripts {
    'client.lua'
}

server_scripts {
    '@oxmysql/lib/MySQL.lua',
    'server.lua'
}

ui_page 'html/index.html'

files {
    'html/index.html',
    'html/reset.css',
    'html/vanta.css',
    'html/style.css',
    'html/icons.js',
    'html/profanity.js',
    'html/translations.js',
    'html/validation.js',
    'html/app.js'
}

dependencies {
    'vanta-core',
    'vanta-spawn'
}
