<?php

namespace Database\Seeders;

use App\Models\Menu;
use App\Models\User;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        User::updateOrCreate(['username' => 'owner01'], [
            'name' => 'Owner CaféGo',
            'email' => 'owner@cafego.com',
            'password' => 'password123',
            'role' => 'owner',
            'is_active' => true,
        ]);

        User::updateOrCreate(['username' => 'kasir01'], [
            'name' => 'Kasir CaféGo',
            'email' => 'kasir@cafego.com',
            'password' => 'password123',
            'role' => 'kasir',
            'is_active' => true,
        ]);

        // [nama, kategori, harga jual, harga pokok (HPP), stok]
        $menus = [
            ['Espresso', 'Coffee', 18000, 6000, 50],
            ['Cafe Latte', 'Coffee', 25000, 9000, 50],
            ['Matcha Latte', 'Non Coffee', 27000, 11000, 40],
            ['Croissant', 'Pastries', 22000, 10000, 30],
            ['Nasi Goreng', 'Food', 32000, 14000, 25],
        ];

        foreach ($menus as [$name, $category, $price, $cost, $stock]) {
            Menu::updateOrCreate(['name' => $name], [
                'category' => $category,
                'description' => 'Sajian premium kami.',
                'price' => $price,
                'cost' => $cost,
                'stock' => $stock,
                'image' => 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=500&h=400&fit=crop',
                'is_active' => true,
            ]);
        }
    }
}
