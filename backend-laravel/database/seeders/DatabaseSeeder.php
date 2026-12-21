<?php

namespace Database\Seeders;

use App\Models\Menu;
use App\Models\User;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    /**
     * Data awal untuk database kosong.
     *
     * Memakai firstOrCreate: data yang sudah ada TIDAK ditimpa, sehingga menjalankan
     * ulang `php artisan db:seed` pada database bersama tidak mengembalikan password
     * yang sudah di-reset, stok, harga, atau gambar yang sudah diubah Owner.
     */
    public function run(): void
    {
        User::firstOrCreate(['username' => 'owner01'], [
            'name' => 'Owner CaféGo',
            'email' => 'owner@cafego.com',
            'password' => 'password123',
            'role' => 'owner',
            'is_active' => true,
        ]);

        User::firstOrCreate(['username' => 'kasir01'], [
            'name' => 'Kasir CaféGo',
            'email' => 'kasir@cafego.com',
            'password' => 'password123',
            'role' => 'kasir',
            'is_active' => true,
        ]);

        $menus = [
            [
                'name' => 'Espresso',
                'category' => 'Coffee',
                'price' => 18000,
                'cost' => 6000,
                'stock' => 50,
                'description' => 'Satu shot kopi pekat dari biji arabika pilihan yang diseduh dengan tekanan tinggi. Rasanya tegas dengan crema keemasan di atasnya, pas untuk penikmat kopi murni.',
                'image' => 'https://images.unsplash.com/photo-1705952285570-113e76f63fb0?q=80&w=687&auto=format&fit=crop',
            ],
            [
                'name' => 'Cafe Latte',
                'category' => 'Coffee',
                'price' => 25000,
                'cost' => 9000,
                'stock' => 50,
                'description' => 'Perpaduan espresso dan susu segar yang di-steam hingga lembut, diakhiri lapisan foam tipis. Creamy, ringan, dan cocok diminum kapan saja.',
                'image' => 'https://images.unsplash.com/photo-1760306081298-93e10f2be897?q=80&w=736&auto=format&fit=crop',
            ],
            [
                'name' => 'Matcha Latte',
                'category' => 'Non Coffee',
                'price' => 27000,
                'cost' => 11000,
                'stock' => 40,
                'description' => 'Bubuk matcha Jepang dikocok dengan susu segar, menghasilkan rasa teh hijau yang earthy dengan sentuhan manis lembut. Tersedia panas maupun dingin.',
                'image' => 'https://images.unsplash.com/photo-1775891395012-b9edf8cecc1b?q=80&w=687&auto=format&fit=crop',
            ],
            [
                'name' => 'Croissant',
                'category' => 'Pastries',
                'price' => 22000,
                'cost' => 10000,
                'stock' => 30,
                'description' => 'Pastry ala Prancis berlapis mentega yang dipanggang setiap pagi. Renyah di luar, lembut berlapis di dalam, teman yang pas untuk secangkir kopi.',
                'image' => 'https://plus.unsplash.com/premium_photo-1674562179816-04fda3958c12?q=80&w=687&auto=format&fit=crop',
            ],
            [
                'name' => 'Nasi Goreng',
                'category' => 'Food',
                'price' => 32000,
                'cost' => 14000,
                'stock' => 25,
                'description' => 'Nasi goreng bumbu rumahan dengan telur mata sapi, suwiran ayam, kerupuk, dan acar segar. Porsi mengenyangkan untuk makan siang atau malam.',
                'image' => 'https://plus.unsplash.com/premium_photo-1694141252774-c937d97641da?q=80&w=688&auto=format&fit=crop',
            ],
        ];

        foreach ($menus as $menu) {
            Menu::firstOrCreate(['name' => $menu['name']], $menu + ['is_active' => true]);
        }
    }
}
