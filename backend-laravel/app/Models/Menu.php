<?php

namespace App\Models;

use MongoDB\Laravel\Eloquent\Model;

class Menu extends Model
{
    protected $connection = 'mongodb';
    protected $collection = 'menus';

    protected $fillable = [
        'name', 'category', 'description', 'price', 'cost', 'stock', 'image', 'is_active',
    ];

    protected $casts = [
        'price' => 'integer',
        'cost' => 'integer',
        'stock' => 'integer',
        'is_active' => 'boolean',
    ];
}
